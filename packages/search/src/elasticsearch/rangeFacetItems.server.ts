import { z } from 'zod';
import { createServerFn } from '@tanstack/react-start';
import type { AggregationsFiltersAggregate, AggregationsFiltersBucket } from '@elastic/elasticsearch/lib/api/types';
import elastic from './client.server';
import { validateFacets, getSearchQuery, GlobaliseSearchStateSchema } from './elastic.server';
import { type Term, toPeriods } from './periods';
import { searchTimeout, toTimeoutMessage } from './searchMessages';
import { createTimedCache, oneHour } from './timedCache';
import { overlapsYears } from './yearRange';
import { dateRange, findFacet, type RangeFacet } from '../fields/facets';
import { indexKeys, indices } from '../indices';

type RangeFacetItemsRequest = z.infer<typeof RangeFacetItemsRequestSchema>;

const RangeFacetItemsRequestSchema = GlobaliseSearchStateSchema.extend({
  index: z.enum(indexKeys),
  key: z.string(),
}).superRefine((data, ctx) => {
  validateFacets(data, ctx);
  if (findFacet(data.index, data.key)?.type !== 'range') {
    ctx.addIssue({ code: 'custom', path: ['key'], message: `Unknown range facet '${data.key}' for index '${data.index}'` });
  }
});

// The periods of an index without a search change with a new index, not with a search
const cached = createTimedCache({ maxAge: oneHour, maxEntries: 20, maxKeyLength: 50 });

/**
 * The number of results per period of a range facet, for a search: the bars of its histogram
 * (glob-portal-infomodel#66). A result counts in every period that its dates overlap, as the
 * filter of the facet finds it in each of them.
 */
const rangeFacetItems = createServerFn({ method: 'POST' })
  .validator(RangeFacetItemsRequestSchema)
  .handler(({ data }): Promise<Term[]> => {
    const isWholeIndex = !data.query && Object.keys(data.facets ?? {}).length === 0;
    return isWholeIndex ? cached(`${data.index}:${data.key}`, () => countPeriods(data)) : countPeriods(data);
  });

async function countPeriods(data: RangeFacetItemsRequest): Promise<Term[]> {
  const index = indices[data.index];
  const { start, end, orOneDate } = findFacet(data.index, data.key) as RangeFacet;
  const periods = toPeriods(dateRange);

  const result = await elastic.search({
    index: index.esIndex,
    size: 0,
    timeout: searchTimeout,
    runtime_mappings: index.runtimeMappings,
    query: await getSearchQuery(elastic, index, data.query, { selected: data.facets, expansions: data.queryExpansions }) ?? undefined,
    aggs: {
      periods: {
        filters: { filters: periods.map((period) => overlapsYears(start, end, period.start, period.end, { orOneDate })) },
      },
    },
  });
  if (result.timed_out) {
    throw new Error(toTimeoutMessage(data.query));
  }

  const buckets = (result.aggregations?.periods as AggregationsFiltersAggregate).buckets as AggregationsFiltersBucket[];
  return periods.map((period, at) => ({ ...period, count: buckets[at].doc_count }));
}

export default rangeFacetItems;
