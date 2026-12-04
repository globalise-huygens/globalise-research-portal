import { queryOptions } from '@tanstack/react-query';
import resultPoints from '../elasticsearch/resultPoints.server';
import type { GlobaliseSearchState } from '../utils/getSearchState';
import type { IndexKey } from '../indices';
import { askedWithinTimeLimit, withinTimeLimit } from './withinTimeLimit';

/** The places of the results of a search on a tab, for the globe */
export default function resultPointsQueryOptions(index: IndexKey, state: GlobaliseSearchState) {
  return queryOptions({
    queryKey: [...resultPointsQueryKey(index), state.query, state.facets, state.queryExpansions],
    staleTime: 1000 * 60 * 5, // 5 minutes
    ...askedWithinTimeLimit,
    queryFn: () => withinTimeLimit((signal) => resultPoints({
      data: { index, query: state.query, facets: state.facets, queryExpansions: state.queryExpansions },
      signal,
    })),
  });
}

export const resultPointsQueryKey = (index: IndexKey) => ['resultPoints', index];
