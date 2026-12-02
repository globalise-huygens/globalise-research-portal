import { z } from 'zod';
import type { TreeQuery } from '@knaw-huc/searchfield';
import type { Client } from '@elastic/elasticsearch';
import type { QueryDslQueryContainer } from '@elastic/elasticsearch/lib/api/types';
import type { QueryExpansions, SearchIndexQuery } from '../indices/indexTypes';
import { overlapsYears } from './yearRange';
import { type IndexKey, indices } from '../indices';

const TreeQuerySchema = z.looseObject({}) as unknown as z.ZodType<TreeQuery>;

// More than a query and its variants ever are; a request with more is not a search
const maxTermLength = 200;
const maxVariants = 200;
const maxExpandedTerms = 50;

export const GlobaliseSearchStateSchema = z.object({
  query: TreeQuerySchema.optional(),
  facets: z.record(z.string(), z.array(z.string())).optional(),
  // The selected spelling variants per word or phrase of the query
  queryExpansions: z.record(z.string().max(maxTermLength), z.array(z.string().max(maxTermLength)).max(maxVariants))
    .refine((expansions) => Object.keys(expansions).length <= maxExpandedTerms, 'Too many terms with variants')
    .optional(),
});

export type SearchQueryOptions = {
  selected?: Record<string, string[]>;
  documentName?: string;
  expansions?: QueryExpansions;
};

export function validateFacets(
  data: { index: IndexKey; facets?: Record<string, string[]> },
  ctx: z.RefinementCtx,
) {
  const { hierarchyFacets, rangeFacets } = indices[data.index];
  for (const [key, values] of Object.entries(data.facets ?? {})) {
    if (Object.hasOwn(rangeFacets, key)) {
      // Years: a date filter is built from them (overlapsYears)
      if (values.length !== 1 || !/^\d{1,4}:\d{1,4}$/.test(values[0])) {
        ctx.addIssue({ code: 'custom', path: ['facets', key], message: `Range facet '${key}' must have format "start:end", in years` });
      }
    } else if (!Object.hasOwn(hierarchyFacets, key)) {
      ctx.addIssue({ code: 'custom', path: ['facets', key], message: `Invalid facet key '${key}' for index '${data.index}'` });
    }
  }
}

export async function getSearchQuery(
  elastic: Client,
  index: SearchIndexQuery,
  query?: TreeQuery,
  { selected, documentName, expansions }: SearchQueryOptions = {},
): Promise<QueryDslQueryContainer | null> {
  const selectedHierarchies = getSelectedForFacet(selected, index.hierarchyFacets);
  const selectedRanges = getSelectedForFacet(selected, index.rangeFacets);
  if (!query && !selectedHierarchies && !selectedRanges && !documentName) {
    return null;
  }

  const esQuery = query ? await index.compile(query, { elastic, expansions }) : undefined;
  if (esQuery === null) {
    return { match_none: {} };
  }
  const hierarchyFilters = selectedHierarchies ? Object.entries(selectedHierarchies).map(([key, value]) => ({
    terms: {
      [index.hierarchyFacets[key].tree]: value,
    },
  })) : [];
  // A range is `from:to` in years (see validateFacets); it keeps what overlaps those years
  const rangeFilters = selectedRanges ? Object.entries(selectedRanges).map(([key, [range]]) => {
    const [from, to] = range.split(':').map(Number);
    return overlapsYears(index.rangeFacets[key].start, index.rangeFacets[key].end, from, to);
  }) : [];
  const documentFilters = documentName ? [{ term: { name: documentName } }] : [];
  const filters = [...hierarchyFilters, ...rangeFilters, ...documentFilters];

  return {
    bool: {
      must: esQuery,
      filter: filters.length > 0 ? filters : undefined,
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
