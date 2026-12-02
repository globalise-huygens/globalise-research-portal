import { queryOptions } from '@tanstack/react-query';
import fetchQueryExpansion from './fetchQueryExpansion';

export type { QueryExpansion, SourceExpansion } from './fetchQueryExpansion';

/** The spelling variants of the plain words and phrases of a query */
export default function getQueryExpansionQueryOptions(terms: string[]) {
  return queryOptions({
    queryKey: ['query_expansion', terms],
    staleTime: 1000 * 60 * 5, // 5 minutes
    queryFn: () => fetchQueryExpansion(terms),
  });
}
