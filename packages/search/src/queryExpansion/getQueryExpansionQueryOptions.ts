import { queryOptions } from '@tanstack/react-query';
import fetchQueryExpansion from './fetchQueryExpansion';

export type { QueryExpansion, SourceExpansion } from './fetchQueryExpansion';

/** The spelling variants of the plain words of a query */
export default function getQueryExpansionQueryOptions(terms: string[]) {
  return queryOptions({
    queryKey: ['query_expansion', terms],
    staleTime: 1000 * 60 * 5, // 5 minutes
    // The search waits for the variants: one attempt, and then it goes on without them. Also
    // when the browser says that it is offline: the search would wait for the network otherwise
    retry: false,
    networkMode: 'always',
    // The variants of a word don't change while the page is open, and a new answer resets what was unticked
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    queryFn: () => fetchQueryExpansion(terms),
  });
}
