import type { SearchState } from '@knaw-huc/faceted-search-react';
import { type SearchTab, type SearchUrlParams, validateSearchUrlParams } from '@globalise/router';

// The tab is not part of the search state: the query and the facets of every tab are
export function toSearchUrlParams({ query, sort, facetValues, page }: SearchState, tab?: SearchTab): SearchUrlParams {
  return validateSearchUrlParams({ ...facetValues, q: query, sort, page, tab });
}

export function toSearchState({ q, sort, page = 1, tab: _tab, ...facetValues }: SearchUrlParams): SearchState {
  return { query: q, sort, facetValues, page };
}
