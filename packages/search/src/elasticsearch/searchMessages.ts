import type { TreeQuery } from '@knaw-huc/searchfield';

/**
 * How long Elasticsearch searches before it stops and the user gets a message instead of results.
 * Less than the ten seconds that the page waits for any answer (queries/withinTimeLimit.ts), so
 * that the message that says what to change in the search is there before that one.
 */
export const searchTimeout = '8s';

export const wildcardTooBroadMessage = 'This wildcard is too broad to search quickly; add more letters.';
export const searchTooSlowMessage = 'This search takes too long. Make it more specific, for example with a year or an extra word.';
/** For a request that the page stopped waiting for; it is followed by "Try again" */
export const noAnswerMessage = 'No answer within ten seconds.';
/** For a request that is larger than the search server takes (requestSize.server.ts) */
export const searchTooLargeMessage = 'This search is too large for the search server. Pick a narrower concept, or search with fewer words or spelling variants.';

const searchMessages = [wildcardTooBroadMessage, searchTooSlowMessage, noAnswerMessage, searchTooLargeMessage];

/** The message for a search that Elasticsearch stopped because it took longer than `searchTimeout` */
export function toTimeoutMessage(query: TreeQuery | undefined): string {
  // The types of the nodes are the only place in a query tree where these texts can be
  const hasWildcard = /"type":"(prefix-)?wildcard"/.test(JSON.stringify(query ?? null));
  return hasWildcard ? wildcardTooBroadMessage : searchTooSlowMessage;
}

/**
 * Fails for an answer that a part of the index did not give: Elasticsearch then answers with the
 * results of the other parts, as if those were all. Such a list is not shown as the results.
 */
export function failIfNotWhole({ _shards: shards }: { _shards: { failed: number; failures?: { reason?: { reason?: string | null } }[] } }) {
  if (shards.failed > 0) {
    throw new Error(`A part of the index failed: ${shards.failures?.[0]?.reason?.reason ?? 'unknown reason'}`);
  }
}

/**
 * Whether a failed request failed with a message for the user. Of an error on the server only its
 * message reaches the browser, so the message itself is what tells them apart from other errors.
 */
export function isSearchMessage(error: unknown): error is Error {
  return error instanceof Error && searchMessages.includes(error.message);
}
