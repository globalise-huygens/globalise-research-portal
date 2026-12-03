import { hashKey, queryOptions } from '@tanstack/react-query';
import type { SearchPageSize } from '@globalise/router';
import search from '../elasticsearch/search.server';
import { isSearchMessage } from '../elasticsearch/searchMessages';
import type { GlobaliseSearchState } from '../utils/getSearchState';
import type { IndexKey } from '../indices';
import type { Sort } from '../indices/sorts';

export type ResultPage = {
  // The first page is 1
  page: number;
  pageSize: SearchPageSize;
  sort: Sort;
};

/** A page of the results of a search on a tab */
export default function searchQueryOptions(index: IndexKey, state: GlobaliseSearchState, { page, pageSize, sort }: ResultPage) {
  const searchKey = ['search', index, state.query, state.facets, state.queryExpansions] as const;
  return queryOptions({
    queryKey: [...searchKey, sort, pageSize, page],
    staleTime: 1000 * 60 * 5, // 5 minutes
    // A search that was stopped for taking too long takes as long the next time
    retry: (failureCount, error) => !isSearchMessage(error) && failureCount < 3,
    // Another page or order of the same search: the results that are shown stay until it is there
    placeholderData: (shown, shownQuery) => (
      shownQuery && hashKey(shownQuery.queryKey.slice(0, searchKey.length)) === hashKey(searchKey) ? shown : undefined
    ),
    queryFn: () => search({
      data: {
        index: index,
        query: state.query,
        facets: state.facets,
        queryExpansions: state.queryExpansions,
        sort,
        offset: pageSize * (page - 1),
        limit: pageSize,
      },
    }),
  });
}
