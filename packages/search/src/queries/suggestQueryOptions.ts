import { queryOptions } from '@tanstack/react-query';
import suggest from '../suggestions/suggest.server';
import type { SuggestRequest } from '../suggestions/suggestionTypes';
import { askedWithinTimeLimit, withinTimeLimit } from './withinTimeLimit';

export default function suggestQueryOptions(request: SuggestRequest) {
  return queryOptions({
    queryKey: ['suggest', request],
    staleTime: 1000 * 60 * 5, // 5 minutes
    ...askedWithinTimeLimit,
    // Typing on cancels the request
    queryFn: ({ signal: cancelled }) => withinTimeLimit((signal) => suggest({ data: request, signal }), cancelled),
  });
}
