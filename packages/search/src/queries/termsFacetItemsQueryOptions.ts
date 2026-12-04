import { queryOptions } from '@tanstack/react-query';
import { withoutFacet } from '../elasticsearch/facetFilters';
import termsFacetItems from '../elasticsearch/termsFacetItems.server';
import type { GlobaliseSearchState } from '../utils/getSearchState';
import { askedWithinTimeLimit, withinTimeLimit } from './withinTimeLimit';
import type { IndexKey } from '../indices';

/**
 * The values of a list facet for a search. `text` is what their labels have to have: the search
 * field above the facets.
 */
export default function termsFacetItemsQueryOptions(index: IndexKey, key: string, state: GlobaliseSearchState, text: string) {
  // The values are counted with the filters of the other facets; those of the facet itself are
  // listed first
  const facets = withoutFacet(state.facets, key);
  const selected = state.facets?.[key] ?? [];

  return queryOptions({
    queryKey: [...termsFacetItemsQueryKey(index, key), state.query, facets, state.queryExpansions, selected, text],
    staleTime: 1000 * 60 * 5, // 5 minutes
    ...askedWithinTimeLimit,
    queryFn: () => withinTimeLimit((signal) => termsFacetItems({
      data: { index, key, query: state.query, facets, queryExpansions: state.queryExpansions, selected, text: text || undefined },
      signal,
    })),
  });
}

export const termsFacetItemsQueryKey = (index: IndexKey, key: string) => ['terms', index, key];
