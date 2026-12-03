import { hashKey, type Query, type QueryKey } from '@tanstack/react-query';

/**
 * For `placeholderData`: what is shown stays while more of the same is loading (another page, more
 * snippets), and not when it is the answer to something else. `sameKey` is the start of the query
 * key that both then have.
 */
export function keepSameSearch<Data>(sameKey: QueryKey) {
  return (shown: Data | undefined, shownQuery: Query<Data, Error, Data> | undefined): Data | undefined => (
    shownQuery && hashKey(shownQuery.queryKey.slice(0, sameKey.length)) === hashKey(sameKey) ? shown : undefined
  );
}
