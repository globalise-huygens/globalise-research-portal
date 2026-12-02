import { infiniteQueryOptions } from '@tanstack/react-query';
import search from '../elasticsearch/search.server';
import { isSearchMessage } from '../elasticsearch/searchMessages';
import type { GlobaliseSearchState } from '../utils/getSearchState';
import type { IndexKey } from '../indices';

export default function searchQueryOptions(index: IndexKey, state: GlobaliseSearchState, pageSize: number) {
  return infiniteQueryOptions({
    queryKey: ['search', pageSize, state.query, state.facets, state.queryExpansions, index],
    staleTime: 1000 * 60 * 5, // 5 minutes
    // A search that was stopped for taking too long takes as long the next time
    retry: (failureCount, error) => !isSearchMessage(error) && failureCount < 3,
    queryFn: ({ pageParam }) => search({
      data: {
        index: index,
        query: state.query,
        facets: state.facets,
        queryExpansions: state.queryExpansions,
        offset: pageSize * pageParam,
        limit: pageSize,
      },
    }),
    initialPageParam: 0,
    getNextPageParam: (_lastPage, _allPages, lastPageParam) => lastPageParam + 1,
  });
}
