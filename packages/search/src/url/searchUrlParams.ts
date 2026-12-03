import type { FacetValues, SearchState } from '@knaw-huc/faceted-search-react';
import { isTabFacetKey, type SearchUrlParams, validateSearchUrlParams } from '@globalise/router';

/**
 * The url of a search state. `shown` is the url as it is: from it stay what the state does not
 * hold. The open tab, the size of a page and the order, which the search writes to the url itself
 * (the library drops the order when a filter changes). And the facets of the tabs with records.
 */
export function toSearchUrlParams({ query, facetValues, page }: SearchState, shown: SearchUrlParams = {}): SearchUrlParams {
  const { tab, size, sort } = shown;
  return validateSearchUrlParams({ ...pickFacets(shown, isTabFacetKey), ...facetValues, q: query, sort, page, tab, size });
}

/**
 * The search state of a url. The facets of the tabs with records are left out: no tab has them
 * until task 7, and the library breaks on the chip of a facet that it does not know.
 */
export function toSearchState({ q, sort, page = 1, tab: _tab, size: _size, ...facetValues }: SearchUrlParams): SearchState {
  return { query: q, sort, facetValues: pickFacets(facetValues, (key) => !isTabFacetKey(key)), page };
}

function pickFacets(values: object, isPicked: (key: string) => boolean): FacetValues {
  const picked = Object.entries(values).filter((entry): entry is [string, string[]] => isPicked(entry[0]) && Array.isArray(entry[1]));
  return Object.fromEntries(picked);
}
