import { z } from 'zod';
import type { TreeQuery } from '@knaw-huc/searchfield';
import type { QueryDslQueryContainer } from '@elastic/elasticsearch/lib/api/types';
import type { RangeFacet, SearchIndexQuery } from '../indices/indexTypes';
import { type IndexKey, indices } from '../indices';

const TreeQuerySchema = z.looseObject({}) as unknown as z.ZodType<TreeQuery>;

export const GlobaliseSearchStateSchema = z.object({
  query: TreeQuerySchema.optional(),
  facets: z.record(z.string(), z.array(z.string())).optional(),
  queryExpansions: z.record(z.string(), z.array(z.string())).optional(),
});

export function validateFacets(
  data: { index: IndexKey; facets?: Record<string, string[]> },
  ctx: z.RefinementCtx,
) {
  const { hierarchyFacets, rangeFacets } = indices[data.index];
  for (const [key, values] of Object.entries(data.facets ?? {})) {
    if (Object.hasOwn(rangeFacets, key)) {
      if (values.length !== 1 || !/^\d+:\d+$/.test(values[0])) {
        ctx.addIssue({ code: 'custom', path: ['facets', key], message: `Range facet '${key}' must have format "start:end"` });
      }
    } else if (!Object.hasOwn(hierarchyFacets, key)) {
      ctx.addIssue({ code: 'custom', path: ['facets', key], message: `Invalid facet key '${key}' for index '${data.index}'` });
    }
  }
}

export type SearchQueryOptions = {
  selected?: Record<string, string[]>;
  documentName?: string;
};

export function getSearchQuery(
  index: SearchIndexQuery,
  query?: TreeQuery,
  { selected, documentName }: SearchQueryOptions = {},
  queryExpansions?: Record<string, string[]>,
): QueryDslQueryContainer | null {
  const selectedHierarchies = getSelectedForFacet(selected, index.hierarchyFacets);
  const selectedRanges = getSelectedForFacet(selected, index.rangeFacets);
  if (!query && !selectedHierarchies && !selectedRanges && !documentName) {
    return null;
  }

  const esQuery = query ? index.compile(query, queryExpansions) : undefined;
  if (esQuery === null) {
    return { match_none: {} };
  }
  const hierarchyFilters = selectedHierarchies ? Object.entries(selectedHierarchies).map(([key, value]) => ({
    terms: {
      [index.hierarchyFacets[key].tree]: value,
    },
  })) : [];
  const ranges = Object.entries(selectedRanges ?? {});
  const rangeFilters = ranges.map(([key, [value]]) => {
    const [start, end] = value.split(':').map(Number);
    return createPeriodFilter(index.rangeFacets[key], { start, end });
  });
  const documentFilters = documentName ? [{ term: { name: documentName } }] : [];
  const filters = [...hierarchyFilters, ...rangeFilters, ...documentFilters];

  return {
    bool: {
      must: esQuery,
      filter: filters.length > 0 ? filters : undefined,
    },
  };
}

export type Period = { start: number; end: number; };

export function createPeriodFilter(facet: RangeFacet, period: Period) {
  const yearAfterEnd = String(period.end + 1);
  const startYear = String(period.start);
  return {
    bool: {
      filter: [
        { range: { [facet.start]: { lt: yearAfterEnd, format: 'yyyy' } } },
        { range: { [facet.end]: { gte: startYear, format: 'yyyy' } } },
      ],
    },
  };
}

function getSelectedForFacet(selected: Record<string, string[]> | undefined, facet: Record<string, unknown>) {
  if (selected) {
    const filtered = Object.fromEntries(
      Object.entries(selected).filter(([key]) =>
        Object.keys(facet).includes(key)));

    if (Object.keys(filtered).length > 0) {
      return filtered;
    }
  }

  return null;
}
