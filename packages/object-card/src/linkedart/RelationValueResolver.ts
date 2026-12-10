import { fetchJson, getJsonUrl, isLinkedArtNode, type LinkedArtNode } from '@globalise/common';
import { queryOptions } from '@tanstack/react-query';
import { isInternalUri } from '@globalise/common/uri';

export function entityResourceQueryOptions(uri: string) {
  return queryOptions({
    queryKey: ['entity-resource', uri],
    enabled: isInternalUri(uri),
    staleTime: Infinity,
    retry: false,
    queryFn: async ({ signal }) => await fetchEntityResource(uri, signal) ?? null,
  });
}

export async function fetchEntityResource(uri: string, signal?: AbortSignal): Promise<LinkedArtNode | undefined> {
  if (!isInternalUri(uri)) {
    return undefined;
  }
  const value = await fetchJson<unknown>(getJsonUrl(uri), {
    signal,
    headers: { Accept: 'application/ld+json, application/json' },
  });
  return isLinkedArtNode(value) ? value : undefined;
}
