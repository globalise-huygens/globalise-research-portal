import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import tabCounts from '../elasticsearch/tabCounts.server';
import type { GlobaliseSearchState } from '../utils/getSearchState';
import { askedWithinTimeLimit, withinTimeLimit } from './withinTimeLimit';

/** The counts of all tabs for a search. `state.facets` are the selected values of all tabs */
export default function tabCountsQueryOptions(state: GlobaliseSearchState) {
  return queryOptions({
    queryKey: ['tabCounts', state.query, state.facets, state.queryExpansions],
    staleTime: 1000 * 60 * 5, // 5 minutes
    // The tabs of the search before stay while the new counts load
    placeholderData: keepPreviousData,
    ...askedWithinTimeLimit,
    queryFn: () => withinTimeLimit((signal) => tabCounts({
      data: { query: state.query, facets: state.facets, queryExpansions: state.queryExpansions },
      signal,
    })),
  });
}
