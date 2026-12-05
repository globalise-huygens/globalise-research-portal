import { z } from 'zod';
import { isBareWildcard, type TreeQuery } from '@knaw-huc/searchfield';
import type { Client } from '@elastic/elasticsearch';
import type { QueryDslQueryContainer } from '@elastic/elasticsearch/lib/api/types';
import type { QueryExpansions, SearchIndexQuery } from '../indices/indexTypes';
import { type ConceptsFacet, findFacet } from '../fields/facets';
import { getConceptHierarchy } from '../hierarchy/conceptHierarchy.server';
import type { IndexKey } from '../indices';
import { type SelectedFacets, type ToConceptValues, toFacetFilters, toYears } from './facetFilters';
import { findHeldConcepts, toHeldValues } from './heldConcepts';
import { maxExpandedTerms } from '../queryExpansion/getExpandableTerms';

// More than a query and its variants ever are; a request with more is not a search. A query tree
// has its text at every level, so it is some times larger than the query of the search bar
const maxQueryTreeLength = 200_000;
const maxTermLength = 200;
const maxVariants = 200;

// More values than a selection ever has; a request with more is not a search. Unticking one
// part of a level of the archive leaves all its other parts selected, and the largest level has 2,924
export const maxFacetValues = 3000;
export const maxFacetValueLength = 500;

const TreeQuerySchema = (z.looseObject({}) as unknown as z.ZodType<TreeQuery>)
  .refine((query) => JSON.stringify(query).length <= maxQueryTreeLength, 'The query is too long')
  .refine((query) => !hasBareWildcard(query), 'A wildcard needs letters');

/**
 * Whether a query tree has a wildcard without letters anywhere in it, as `*` is. The search bar
 * refuses that (`parseQuery`), but a request can be written by hand, and such a wildcard asks
 * the index for every word it has.
 */
function hasBareWildcard(part: unknown): boolean {
  if (Array.isArray(part)) {
    return part.some(hasBareWildcard);
  }
  if (typeof part !== 'object' || part === null) {
    return false;
  }
  const { type, value } = part as { type?: unknown; value?: unknown };
  const isWildcard = type === 'wildcard' || type === 'prefix-wildcard';
  return (isWildcard && (typeof value !== 'string' || isBareWildcard(value))) || Object.values(part).some(hasBareWildcard);
}

export const GlobaliseSearchStateSchema = z.object({
  query: TreeQuerySchema.optional(),
  facets: z.record(z.string(), z.array(z.string().max(maxFacetValueLength)).max(maxFacetValues)).optional(),
  // The selected spelling variants per word of the query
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
  const filters = [...toFacetFilters(index.facets, selected, await findConceptValues(elastic, index, selected)), ...documentFilters];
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

// What the ticked levels of the trees of concepts stand for: the concepts at and below a level,
// from the hierarchy of the thesaurus, as far as the field of the tree holds them. Only a tree
// with a selection needs the two
async function findConceptValues(
  elastic: Client,
  index: SearchIndexQuery,
  selected: SelectedFacets = {},
): Promise<ToConceptValues | undefined> {
  const trees = index.facets.filter((facet): facet is ConceptsFacet => facet.type === 'concepts' && selected[facet.key]?.length > 0);
  if (trees.length === 0) {
    return undefined;
  }
  const hierarchy = await getConceptHierarchy();
  const held = new Map(await Promise.all(trees.map(async ({ field }) => [field, await findHeldConcepts(elastic, index, field)] as const)));
  return ({ field }, { id, itself }) => toHeldValues(held.get(field)!, itself ? [id] : hierarchy.withNarrower(id));
}
