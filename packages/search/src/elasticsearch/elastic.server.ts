import { z } from 'zod';
import type { TreeQuery } from '@knaw-huc/searchfield';
import type { Client } from '@elastic/elasticsearch';
import type { QueryDslQueryContainer } from '@elastic/elasticsearch/lib/api/types';
import type { QueryExpansions, SearchIndexQuery } from '../indices/indexTypes';
import { findFacet } from '../fields/facets';
import { getConceptHierarchy } from '../hierarchy/conceptHierarchy.server';
import type { IndexKey } from '../indices';
import { type SelectedFacets, toFacetFilters, toYears } from './facetFilters';

const TreeQuerySchema = z.looseObject({}) as unknown as z.ZodType<TreeQuery>;

// More than a query and its variants ever are; a request with more is not a search
const maxTermLength = 200;
const maxVariants = 200;
const maxExpandedTerms = 50;

// More values than a selection ever has; a request with more is not a search. Unticking one
// part of a level of the archive leaves all its other parts selected, and the largest level has 2,924
export const maxFacetValues = 3000;
export const maxFacetValueLength = 500;

export const GlobaliseSearchStateSchema = z.object({
  query: TreeQuerySchema.optional(),
  facets: z.record(z.string(), z.array(z.string().max(maxFacetValueLength)).max(maxFacetValues)).optional(),
  // The selected spelling variants per word or phrase of the query
  queryExpansions: z.record(z.string().max(maxTermLength), z.array(z.string().max(maxTermLength)).max(maxVariants))
    .refine((expansions) => Object.keys(expansions).length <= maxExpandedTerms, 'Too many terms with variants')
    .optional(),
});

export type SearchQueryOptions = {
  selected?: SelectedFacets;
  documentName?: string;
  expansions?: QueryExpansions;
};

export function validateFacets(
  data: { index: IndexKey; facets?: SelectedFacets },
  ctx: z.RefinementCtx,
) {
  for (const [key, values] of Object.entries(data.facets ?? {})) {
    const facet = findFacet(data.index, key);
    if (!facet) {
      ctx.addIssue({ code: 'custom', path: ['facets', key], message: `Invalid facet key '${key}' for index '${data.index}'` });
    } else if (facet.type === 'range' && (values.length !== 1 || !toYears(values[0]))) {
      // Years: a date filter is built from them (overlapsYears)
      ctx.addIssue({ code: 'custom', path: ['facets', key], message: `Range facet '${key}' must have format "start:end", in years` });
    }
  }
}

/** The query of a search: the query of the search bar, filtered by the selected values of the facets */
export async function getSearchQuery(
  elastic: Client,
  index: SearchIndexQuery,
  query?: TreeQuery,
  { selected, documentName, expansions }: SearchQueryOptions = {},
): Promise<QueryDslQueryContainer | null> {
  const documentFilters = documentName ? [{ term: { name: documentName } }] : [];
  // Only a tree of concepts needs the hierarchy of the thesaurus
  const hasConcepts = index.facets.some((facet) => facet.type === 'concepts' && selected?.[facet.key]?.length);
  const withNarrower = hasConcepts ? (await getConceptHierarchy()).withNarrower : undefined;
  const filters = [...toFacetFilters(index.facets, selected, withNarrower), ...documentFilters];
  if (!query && filters.length === 0) {
    return null;
  }

  const esQuery = query ? await index.compile(query, { elastic, expansions }) : undefined;
  if (esQuery === null) {
    return { match_none: {} };
  }

  return {
    bool: {
      must: esQuery,
      filter: filters.length > 0 ? filters : undefined,
    },
  };
}
