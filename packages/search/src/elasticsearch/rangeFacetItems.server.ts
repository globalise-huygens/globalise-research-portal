import { z } from 'zod';
import { createServerFn } from '@tanstack/react-start';
import type { AggregationsFiltersBucket } from '@elastic/elasticsearch/lib/api/types';
import elastic from './client.server';
import {
  validateFacets,
  getSearchQuery,
  createPeriodFilter,
  GlobaliseSearchStateSchema,
  type Period,
} from './elastic.server';
import { indexKeys, indices } from '../indices';

type PeriodCounts = { periods: { buckets: AggregationsFiltersBucket[] } };

export type Term = {
  start: number;
  end: number;
  count: number;
};

const RangeFacetItemsRequestSchema = GlobaliseSearchStateSchema.extend({
  index: z.enum(indexKeys),
  key: z.string(),
}).superRefine((data, ctx) => {
  validateFacets(data, ctx);
  if (!Object.hasOwn(indices[data.index].rangeFacets, data.key)) {
    ctx.addIssue({ code: 'custom', path: ['key'], message: `Unknown range facet '${data.key}' for index '${data.index}'` });
  }
});

const periods = binPeriods({ start: 1600, end: 1824, size: 25 });

const rangeFacetItems = createServerFn({ method: 'POST' })
  .validator(RangeFacetItemsRequestSchema)
  .handler(async ({ data }): Promise<Term[]> => {
    const index = indices[data.index];
    const facet = index.rangeFacets[data.key];
    const query = getSearchQuery(
      index,
      data.query,
      { selected: data.facets },
      data.queryExpansions,
    );
    const filters = periods.map((period) => createPeriodFilter(facet, period));
    const result = await elastic.search<unknown, PeriodCounts>({
      index: index.esIndex,
      size: 0,
      aggs: { periods: { filters: { filters } } },
      query: query ?? undefined,
    });

    const { buckets } = result.aggregations!.periods;
    return periods.map((period, at) => ({
      ...period,
      count: buckets[at].doc_count,
    }));
  });

function binPeriods({ start, end, size }: Period & { size: number }) {
  const count = Math.ceil((end - start + 1) / size);
  return Array.from({ length: count }, (_, at) => {
    const periodStart = start + at * size;
    const periodEnd = Math.min(periodStart + size - 1, end);
    return { start: periodStart, end: periodEnd };
  });
}

export default rangeFacetItems;
