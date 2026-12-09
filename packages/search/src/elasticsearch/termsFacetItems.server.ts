import { z } from 'zod';
import { createServerFn } from '@tanstack/react-start';
import type { AggregationsStringTermsAggregate, AggregationsStringTermsBucket } from '@elastic/elasticsearch/lib/api/types';
import elastic from './client.server';
import describeValues from './describeValues';
import {
  validateFacets, getSearchQuery, GlobaliseSearchStateSchema, maxFacetValueLength, maxFacetValues,
} from './elastic.server';
import { type FacetItemList, listValues } from './facetItems';
import { countParts } from './joinedValues';
import { searchTimeout, toTimeoutMessage } from './searchMessages';
import { findFacet, type TermsFacet } from '../fields/facets';
import { indexKeys, indices } from '../indices';

// Every value of a facet is counted: the largest facet has fewer values than this
const maxValues = 10000;

const TermsFacetItemsRequestSchema = GlobaliseSearchStateSchema.extend({
  index: z.enum(indexKeys),
  key: z.string(),
  // What the label of a value has to have: the text of the search field above the facets
  text: z.string().max(100).optional(),
  // The selected values of the facet itself. They are listed first, whatever their number of results
  selected: z.array(z.string().max(maxFacetValueLength)).max(maxFacetValues).optional(),
}).superRefine((data, ctx) => {
  validateFacets(data, ctx);
  if (findFacet(data.index, data.key)?.type !== 'terms') {
    ctx.addIssue({ code: 'custom', path: ['key'], message: `Unknown list facet '${data.key}' for index '${data.index}'` });
  }
});

/**
 * The values of a list facet for a search, with their labels and their number of results:
 * `data.facets` are the selected values of the other facets of the tab.
 */
const termsFacetItems = createServerFn({ method: 'POST' })
  .validator(TermsFacetItemsRequestSchema)
  .handler(async ({ data }): Promise<FacetItemList> => {
    const index = indices[data.index];
    const facet = findFacet(data.index, data.key) as TermsFacet;

    const result = await elastic.search({
      index: index.esIndex,
      size: 0,
      timeout: searchTimeout,
      query: await getSearchQuery(elastic, index, data.query, { selected: data.facets, expansions: data.queryExpansions }) ?? undefined,
      aggs: { values: { terms: { field: facet.field, size: maxValues } } },
    });
    if (result.timed_out) {
      throw new Error(toTimeoutMessage(data.query));
    }

    const buckets = (result.aggregations?.values as AggregationsStringTermsAggregate).buckets as AggregationsStringTermsBucket[];
    const values = buckets.map((bucket) => ({ value: bucket.key as string, count: bucket.doc_count }));
    const counted = facet.separator === undefined ? values : countParts(values, facet.separator);
    const selected = data.selected ?? [];
    const describe = await describeValues(elastic, facet, counted.map(({ value }) => value), selected);
    return listValues(counted, describe, { text: data.text, selected });
  });

export default termsFacetItems;
