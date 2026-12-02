import type { TreeQuery } from '@knaw-huc/searchfield';

/** How long a search may take before the user gets a message instead of results */
export const searchTimeout = '10s';

export const wildcardTooBroadMessage = 'This wildcard is too broad to search quickly; add more letters.';
export const searchTooSlowMessage = 'This search takes too long. Make it more specific, for example with a year or an extra word.';

const searchMessages = [wildcardTooBroadMessage, searchTooSlowMessage];

/** The message for a search that Elasticsearch stopped because it took longer than `searchTimeout` */
export function toTimeoutMessage(query: TreeQuery | undefined): string {
  // The types of the nodes are the only place in a query tree where these texts can be
  const hasWildcard = /"type":"(prefix-)?wildcard"/.test(JSON.stringify(query ?? null));
  return hasWildcard ? wildcardTooBroadMessage : searchTooSlowMessage;
}

/**
 * Whether a failed request failed with a message for the user. Of an error on the server only its
 * message reaches the browser, so the message itself is what tells them apart from other errors.
 */
export function isSearchMessage(error: unknown): error is Error {
  return error instanceof Error && searchMessages.includes(error.message);
}
