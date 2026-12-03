import { useCallback } from 'react';
import { getRouteApi } from '@globalise/router';
import { addToQuery } from './addToQuery';

const route = getRouteApi('/search');

/**
 * "Add to search" of a facet value (glob-portal-infomodel#122, section 3.2): writes the value in
 * the search bar as a part of the query, takes it out of the selection of its facet, and searches
 * again. One step in the history, so the back button returns to the search before.
 *
 * `stateKey` is the key of the facet in the url; `values` are the selected values that the part of
 * the query stands for.
 */
export function useAddToSearch(stateKey: string) {
  const navigate = route.useNavigate();

  return useCallback((part: string, values: readonly string[]) => void navigate({
    search: (params) => {
      const selected = (params as Record<string, unknown>)[stateKey];
      const others = Array.isArray(selected) ? selected.filter((value) => !values.includes(value as string)) : [];
      return { ...params, q: addToQuery(params.q, part), [stateKey]: others.length > 0 ? others : undefined, page: undefined };
    },
  }), [navigate, stateKey]);
}
