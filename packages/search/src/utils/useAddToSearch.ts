import { useCallback } from 'react';
import { getRouteApi } from '@globalise/router';
import { addToQuery } from './addToQuery';

const route = getRouteApi('/search');

/**
 * "Add to search" of a facet value (glob-portal-infomodel#122, section 3.2): writes the value in
 * the search bar as a part of the query, empties the selection of its facet, and searches again.
 * One step in the history, so the back button returns to the search before.
 *
 * The whole selection of the facet goes, not only the value: the number behind a value is for
 * the query and the other facets, and that is what the search then finds. With another value of
 * the facet still ticked, the results would have to be both.
 *
 * `stateKey` is the key of the facet in the url; `part` is the value as a part of a query.
 */
export function useAddToSearch(stateKey: string) {
  const navigate = route.useNavigate();

  return useCallback((part: string) => void navigate({
    search: (params) => ({ ...params, q: addToQuery(params.q, part), [stateKey]: undefined, page: undefined }),
  }), [navigate, stateKey]);
}
