import type { SearchState } from '@knaw-huc/faceted-search-react';
import { type SearchUrlParams, validateSearchUrlParams } from '@globalise/router';

// The tab and the size of a page are not part of the search state: they stay as the url has them
type KeptUrlParams = Pick<SearchUrlParams, 'tab' | 'size'>;

export function toSearchUrlParams({ query, sort, facetValues, page }: SearchState, { tab, size }: KeptUrlParams = {}): SearchUrlParams {
  return validateSearchUrlParams({ ...facetValues, q: query, sort, page, tab, size });
}

export function toSearchState({ q, sort, page = 1, tab: _tab, size: _size, ...facetValues }: SearchUrlParams): SearchState {
  return { query: q, sort, facetValues, page };
}
