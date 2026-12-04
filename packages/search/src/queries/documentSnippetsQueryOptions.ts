import { queryOptions } from '@tanstack/react-query';
import documentSnippets from '../elasticsearch/documentSnippets.server';
import type { GlobaliseSearchState } from '../utils/getSearchState';
import { keepSameSearch } from './keepSameSearch';
import { askedWithinTimeLimit, withinTimeLimit } from './withinTimeLimit';

/** The first `limit` snippets of a document for a search, with their scans, and how many there are */
export default function documentSnippetsQueryOptions(state: GlobaliseSearchState, document: string, limit: number) {
  const documentKey = ['documentSnippets', document, state.query, state.facets, state.queryExpansions] as const;
  return queryOptions({
    queryKey: [...documentKey, limit],
    staleTime: 1000 * 60 * 5, // 5 minutes
    ...askedWithinTimeLimit,
    // The snippets that are listed stay while more of them load
    placeholderData: keepSameSearch(documentKey),
    queryFn: () => withinTimeLimit((signal) => documentSnippets({
      data: { query: state.query, facets: state.facets, queryExpansions: state.queryExpansions, document, limit },
      signal,
    })),
  });
}
