import { queryOptions } from '@tanstack/react-query';
import { withoutFacet } from '../elasticsearch/facetFilters';
import rangeFacetItems from '../elasticsearch/rangeFacetItems.server';
import type { GlobaliseSearchState } from '../utils/getSearchState';
import { askedWithinTimeLimit, withinTimeLimit } from './withinTimeLimit';
import type { IndexKey } from '../indices';

export default function rangeFacetItemsQueryOptions(index: IndexKey, key: string, state: GlobaliseSearchState) {
  // Without the period of this facet: its histogram shows every period, with the filters of the other facets
  const facets = withoutFacet(state.facets, key);

  return queryOptions({
    queryKey: [...rangeFacetItemsQueryKey(index, key), state.query, facets, state.queryExpansions],
    staleTime: 1000 * 60 * 5, // 5 minutes
    ...askedWithinTimeLimit,
    queryFn: () => withinTimeLimit((signal) => rangeFacetItems({
      data: { index, key, query: state.query, facets, queryExpansions: state.queryExpansions },
      signal,
    })),
  });
}

export const rangeFacetItemsQueryKey = (index: IndexKey, key: string) => ['range', index, key];
