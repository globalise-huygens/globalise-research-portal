import type { FacetValues, SearchState } from '@knaw-huc/faceted-search-react';
import { isTabFacetKey, type SearchUrlParams, validateSearchUrlParams } from '@globalise/router';
import { toYears } from '../elasticsearch/facetFilters';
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
  return { query: q, sort, facetValues: pickFacets(facetValues, (key, values) => isFacet(key) && isSelection(key, values)), page };
}

// A period is one value, `from:to`, with the earlier year first. Anything else in an address
// (`date=1700`) is no filter: the server would refuse the whole search for it
function isSelection(key: string, values: string[]): boolean {
  if (facetsByStateKey.get(key)?.type !== 'range') {
    return true;
  }
  const years = values.length === 1 ? toYears(values[0]) : undefined;
  return years !== undefined && years[0] <= years[1];
}

function pickFacets(values: object, isPicked: (key: string, values: string[]) => boolean): FacetValues {
  const picked = Object.entries(values)
    .filter((entry): entry is [string, string[]] => Array.isArray(entry[1]) && isPicked(entry[0], entry[1] as string[]));
  return Object.fromEntries(picked);
}
