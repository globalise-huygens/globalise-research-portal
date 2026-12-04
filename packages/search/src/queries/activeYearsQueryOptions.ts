import { queryOptions } from '@tanstack/react-query';
import activeYears from '../elasticsearch/activeYears.server';

/** The years in which each ship of a page of results is known, from its record and its voyages */
export default function activeYearsQueryOptions(ids: string[]) {
  return queryOptions({
    queryKey: ['activeYears', ids],
    staleTime: 1000 * 60 * 60, // An hour: the records do not change with the search
    // The years of the index stand in when the records can't be read
    retry: false,
    queryFn: () => activeYears({ data: { ids } }),
  });
}
