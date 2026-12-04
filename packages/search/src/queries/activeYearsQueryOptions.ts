import { queryOptions } from '@tanstack/react-query';
import activeYears from '../elasticsearch/activeYears.server';
import type { Period } from '../indices/dateText';
import { askedWithinTimeLimit, withinTimeLimit } from './withinTimeLimit';

const oneMinute = 1000 * 60;

/** The years in which each ship of a page of results is known, from its record and its voyages */
export default function activeYearsQueryOptions(ids: string[]) {
  return queryOptions<Record<string, Period>>({
    queryKey: ['activeYears', ids],
    // An hour: the records do not change with the search. An answer without some of the ships is
    // asked for again soon: those could not be read in time
    staleTime: ({ state }) => (ids.every((id) => state.data?.[id]) ? 60 * oneMinute : oneMinute),
    ...askedWithinTimeLimit,
    // Another page of results cancels the request
    queryFn: ({ signal: cancelled }) => withinTimeLimit((signal) => activeYears({ data: { ids }, signal }), cancelled),
  });
}
