import { z } from 'zod';
import { createServerFn } from '@tanstack/react-start';
import { AggregationsStringTermsAggregate, AggregationsStringTermsBucket } from '@elastic/elasticsearch/lib/api/types';
import elastic from './client.server';
import { getPathLabel, pathSeparator } from './labels.server';
import { cachePromise } from './cachePromise';
import { validateFacets, getSearchQuery, GlobaliseSearchStateSchema } from './elastic.server';
import type { FacetItem } from './facetItems';
import { findFacet, type HierarchyFacet } from '../fields/facets';
import { indexKeys, indices } from '../indices';
import { toPill } from '../suggestions/pillText';

type HierarchyFacetItemsRequest = z.infer<typeof HierarchyFacetItemsRequestSchema>;

export type HierarchyFacetItem = FacetItem;

const HierarchyFacetItemsRequestSchema = GlobaliseSearchStateSchema.extend({
  index: z.enum(indexKeys),
  key: z.string(),
}).superRefine((data, ctx) => {
  validateFacets(data, ctx);
  if (findFacet(data.index, data.key)?.type !== 'hierarchy') {
    ctx.addIssue({ code: 'custom', path: ['key'], message: `Unknown hierarchy facet '${data.key}' for index '${data.index}'` });
  }
});

const separator = pathSeparator;
const cache = new Map<string, Promise<HierarchyFacetItem[]>>();

const hierarchyFacetItems = createServerFn({ method: 'POST' })
  .validator(HierarchyFacetItemsRequestSchema)
  .handler(async ({ data }) => {
    const cacheKey = `${data.index}:${data.key}`;
    if (!data.query && (!data.facets || Object.keys(data.facets).length === 0)) {
      return cachePromise(cache, cacheKey, () => getHierarchyFacetItems(data));
    }
    return getHierarchyFacetItems(data);
  });

function countMissing(items: HierarchyFacetItem[]) {
  for (const item of items) {
    if (item.children && item.children.length > 0) {
      countMissing(item.children);
      if (item.count === 0) {
        item.count = item.children.reduce((sum, child) => sum + child.count, 0);
      }
    }
  }
}

async function getHierarchyFacetItems(data: HierarchyFacetItemsRequest) {
  const index = indices[data.index];
  const { tree: field, pill } = findFacet(data.index, data.key) as HierarchyFacet;
  const result = await elastic.search({
    index: index.esIndex,
    size: 0,
    aggs: {
      items: {
        terms: {
          field,
          size: 10000,
          order: {
            _count: 'desc',
          },
        },
      },
    },
    query: await getSearchQuery(elastic, index, data.query, { selected: data.facets, expansions: data.queryExpansions }) ?? undefined,
  });

  const tree = ((result.aggregations?.items as AggregationsStringTermsAggregate)
    ?.buckets as AggregationsStringTermsBucket[])
    ?.reduce<HierarchyFacetItem[]>((tree, bucket) => {
      (bucket.key as string).split(separator).reduce((children, id, idx, parts) => {
        const path = parts.slice(0, idx + 1).join(separator);
        let item = children.find((x) => x.id === path);
        if (!item) {
          const label = getPathLabel(path);
          item = {
            id: path,
            label,
            count: 0,
            children: [],
            // The whole path is the id of the pill: the field of the index holds every level of it
            pill: pill && toPill(pill, path, label),
          };
          children.push(item);
        }

        if (idx === parts.length - 1) {
          item.count = bucket.doc_count;
        }

        return item.children ?? [];
      }, tree);

      return tree;
    }, []) ?? [];

  countMissing(tree);
  return tree;
}

export default hierarchyFacetItems;
