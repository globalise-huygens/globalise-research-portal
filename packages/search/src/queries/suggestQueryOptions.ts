import { queryOptions } from '@tanstack/react-query';
import suggest from '../suggestions/suggest.server';
import type { SuggestRequest } from '../suggestions/suggestionTypes';

export default function suggestQueryOptions(request: SuggestRequest) {
  return queryOptions({
    queryKey: ['suggest', request],
    staleTime: 1000 * 60 * 5, // 5 minutes
    // Without suggestions the bar still works, and the next key asks again
    retry: false,
    queryFn: ({ signal }) => suggest({ data: request, signal }),
  });
}
