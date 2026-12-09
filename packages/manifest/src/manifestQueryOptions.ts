import { queryOptions } from '@tanstack/react-query';
import { fetchPatchManifest } from '@globalise/facsimile';

export function manifestQueryOptions(url: string) {
  return queryOptions({
    queryKey: ['manifest', url],
    queryFn: ({ signal }) => fetchPatchManifest(url, signal),
    staleTime: Infinity,
  });
}
