import { z } from 'zod';
import { isBareRegex, isBareWildcard, type TreeQuery } from '@knaw-huc/searchfield';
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
// Deeper than a query ever is: brackets in brackets, each some levels of the tree. What reads a
// tree after this check (JSON.stringify, the compilers) calls itself per level
const maxQueryTreeDepth = 200;
const maxTermLength = 200;
const maxVariants = 200;

// More values than a selection ever has; a request with more is not a search. Unticking one
// part of a level of the archive leaves all its other parts selected, and the largest level has 2,924
export const maxFacetValues = 3000;
export const maxFacetValueLength = 500;

const TreeQuerySchema = (z.looseObject({}) as unknown as z.ZodType<TreeQuery>).superRefine((query, ctx) => {
  const problem = findProblem(query);
  if (problem) {
    ctx.addIssue({ code: 'custom', message: problem });
  } else if (JSON.stringify(query).length > maxQueryTreeLength) {
    ctx.addIssue({ code: 'custom', message: 'The query is too long' });
  }
});

/**
 * What is wrong with a query tree, if anything: it is nested deeper than a query ever is, or it
 * has a part anywhere in it that asks the index for every word it has. That is a wildcard of
 * `*` and `?` alone, a regular expression of "any character" alone (`.*`), or a word that ends
 * in `*` with nothing before it. The search bar refuses those (`parseQuery`), with the same
 * rules, but a request can be written by hand. The tree is walked without recursion: a request
 * can be nested deeper than a function can call itself.
 */
function findProblem(query: unknown): string | undefined {
  const parts = [{ part: query, depth: 1 }];
  while (parts.length > 0) {
    const { part, depth } = parts.pop()!;
    if (typeof part !== 'object' || part === null) {
      continue;
    }
    if (depth > maxQueryTreeDepth) {
      return 'The query is nested too deep';
    }
    const { type, value } = part as { type?: unknown; value?: unknown };
    if (isForEveryWord(type, value)) {
      return 'A wildcard or a regular expression needs more than “any character”';
    }
    for (const inside of Object.values(part)) {
      parts.push({ part: inside, depth: depth + 1 });
    }
  }
  return undefined;
}

// `value` of a prefix is the text before its `*`, as it is: `\**` is the words that start with a star
function isForEveryWord(type: unknown, value: unknown): boolean {
  switch (type) {
    case 'wildcard':
      return typeof value !== 'string' || isBareWildcard(value);
    case 'prefix-wildcard':
      return typeof value !== 'string' || value === '';
    case 'regex':
      return typeof value !== 'string' || isBareRegex(value);
    default:
      return false;
  }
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
