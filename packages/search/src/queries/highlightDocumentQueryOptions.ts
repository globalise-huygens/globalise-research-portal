import { queryOptions, skipToken } from '@tanstack/react-query';
import highlightDocument from '../elasticsearch/highlightDocument.server';
import type { ManifestSearchState } from '../utils/getManifestSearchState';
import { askedWithinTimeLimit, withinTimeLimit } from './withinTimeLimit';

export default function highlightDocumentQueryOptions(state: ManifestSearchState | null) {
  return queryOptions({
    queryKey: ['highlightDocument', state],
    staleTime: Infinity,
    ...askedWithinTimeLimit,
    queryFn: state ? () => withinTimeLimit((signal) => highlightDocument({ data: state, signal })) : skipToken,
  });
}
