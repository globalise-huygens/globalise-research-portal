import type { FacetValues, SearchState } from '@knaw-huc/faceted-search-react';
import { isTabFacetKey, type SearchUrlParams, validateSearchUrlParams } from '@globalise/router';
import { facetsByStateKey } from '../fields/facets';

const isFacet = (key: string) => facetsByStateKey.has(key);

/**
 * The url of a search state. `shown` is the url as it is: from it stay what the state does not
 * hold. The open tab, the size of a page and the order, which the search writes to the url itself
 * (the library drops the order when a filter changes). And a parameter that has the form of a
 * facet of a tab but is none.
 */
export function toSearchUrlParams({ query, facetValues, page }: SearchState, shown: SearchUrlParams = {}): SearchUrlParams {
  const { tab, size, sort } = shown;
  const unknown = pickFacets(shown, (key) => isTabFacetKey(key) && !isFacet(key));
  return validateSearchUrlParams({ ...unknown, ...facetValues, q: query, sort, page, tab, size });
}

/**
 * The search state of a url: the query, the page and the selected values of the facets of every
 * tab (fields/facets.ts). A parameter that is no facet is left out: the router lets every
 * `<tab>.<name>` through, and the library breaks on a facet that it does not know.
 */
export function toSearchState({ q, sort, page = 1, tab: _tab, size: _size, ...facetValues }: SearchUrlParams): SearchState {
  return { query: q, sort, facetValues: pickFacets(facetValues, isFacet), page };
}

function pickFacets(values: object, isPicked: (key: string) => boolean): FacetValues {
  const picked = Object.entries(values).filter((entry): entry is [string, string[]] => isPicked(entry[0]) && Array.isArray(entry[1]));
  return Object.fromEntries(picked);
}
