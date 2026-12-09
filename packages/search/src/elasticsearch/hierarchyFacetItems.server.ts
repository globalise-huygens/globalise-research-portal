import { z } from 'zod';
import { createServerFn } from '@tanstack/react-start';
import { AggregationsStringTermsAggregate, AggregationsStringTermsBucket } from '@elastic/elasticsearch/lib/api/types';
import { toJsonResponse, stringifyTyped, type JsonString } from '../utils/toJsonResponse.ts';
import elastic from './client.server';
import { describeConcepts } from './describeValues';
import { getPathLabel } from './labels.server';
import { cachePromise } from './cachePromise';
import { validateFacets, getSearchQuery, GlobaliseSearchStateSchema } from './elastic.server';
import type { FacetItem } from './facetItems';
import { searchTimeout, toTimeoutMessage } from './searchMessages';
import { findFacet, type HierarchyFacet, pathSeparator } from '../fields/facets';
import { indexKeys, indices } from '../indices';

type HierarchyFacetItemsRequest = z.infer<typeof HierarchyFacetItemsRequestSchema>;

const HierarchyFacetItemsRequestSchema = GlobaliseSearchStateSchema.extend({
  index: z.enum(indexKeys),
  key: z.string(),
}).superRefine((data, ctx) => {
  validateFacets(data, ctx);
  if (findFacet(data.index, data.key)?.type !== 'hierarchy') {
    ctx.addIssue({ code: 'custom', path: ['key'], message: `Unknown hierarchy facet '${data.key}' for index '${data.index}'` });
  }
});

const cache = new Map<string, Promise<JsonString<FacetItem[]>>>();

const hierarchyFacetItems = createServerFn({ method: 'POST' })
  .validator(HierarchyFacetItemsRequestSchema)
  // Use JSON.stringify to serialize large amounts of data:
  .handler(async ({ data }) => {
    const cacheKey = `${data.index}:${data.key}`;
    if (!data.query && (!data.facets || Object.keys(data.facets).length === 0)) {
      return toJsonResponse(await cachePromise(cache, cacheKey, () => getHierarchyFacetItems(data).then(stringifyTyped)));
    }
    return toJsonResponse(stringifyTyped(await getHierarchyFacetItems(data)));
  });

// A level that no document has as its own value has the number of the levels below it
function countMissing(items: FacetItem[]) {
  for (const item of items) {
    if (item.children && item.children.length > 0) {
      countMissing(item.children);
      if (item.count === 0) {
        item.count = item.children.reduce((sum, child) => sum + child.count, 0);
      }
    }
  }
}

// The levels that are concepts have the label of their record in the thesaurus, as the concepts of
// the other tabs have, and its other labels to be found by. The file of labels (labels.server.ts)
// is that of the archive: it has a Dutch label for some document types, and none for others
async function labelConcepts(tree: FacetItem[]) {
  const items = flatten(tree);
  const concepts = await describeConcepts(elastic, items.map(({ id }) => id));
  for (const item of items) {
    const { label, names } = concepts.get(item.id) ?? {};
    if (label) {
      item.label = label;
      item.names = names && [...names];
    }
  }
}

const flatten = (items: FacetItem[]): FacetItem[] => items.flatMap((item) => [item, ...flatten(item.children ?? [])]);

async function getHierarchyFacetItems(data: HierarchyFacetItemsRequest) {
  const index = indices[data.index];
  const { tree: field, ofConcepts } = findFacet(data.index, data.key) as HierarchyFacet;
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
    timeout: searchTimeout,
    query: await getSearchQuery(elastic, index, data.query, { selected: data.facets, expansions: data.queryExpansions }) ?? undefined,
  });
  if (result.timed_out) {
    throw new Error(toTimeoutMessage(data.query));
  }

  // A value is a path, `a|b|c`: each of its steps becomes a level of the tree, under the step before it
  const tree = ((result.aggregations?.items as AggregationsStringTermsAggregate)
    ?.buckets as AggregationsStringTermsBucket[])
    ?.reduce<FacetItem[]>((tree, bucket) => {
      (bucket.key as string).split(pathSeparator).reduce((children, id, idx, parts) => {
        const path = parts.slice(0, idx + 1).join(pathSeparator);
        let item = children.find((x) => x.id === path);
        if (!item) {
          const label = getPathLabel(path);
          item = {
            id: path,
            label,
            count: 0,
            children: [],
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
  if (ofConcepts) {
    await labelConcepts(tree);
  }
  return tree;
}

export default hierarchyFacetItems;
