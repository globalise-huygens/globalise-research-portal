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

  return useCallback((part: string) => {
    markSearchBar(false);
    void navigate({
      search: (params) => ({ ...params, q: addToQuery(params.q, part), [stateKey]: undefined, page: undefined }),
    });
  }, [navigate, stateKey]);
}

/** What "add to search" does and how it differs from a tick, for the tooltip of its button */
export const addToSearchHint = 'Add to the search bar. A term in the search bar searches every tab; a tick filters this tab only.';

// The id of the search bar on the page (SearchField.tsx), and the attribute that lights it up
// (SearchField.module.css)
const searchBarId = 'archive-search';
const receivesAttribute = 'data-receives';

// The bar is marked on the page itself, not through the state of the page: nothing else changes
// with it, and the pointer passes many of these buttons on its way down a list
function markSearchBar(isMarked: boolean) {
  document.getElementById(searchBarId)?.toggleAttribute(receivesAttribute, isMarked);
}

/**
 * For a button that adds something to the search: while the pointer or the focus is on it, the
 * search bar lights up, to show where the value goes and that this is not a filter.
 */
export const showsWhereItGoes = {
  onHoverStart: () => markSearchBar(true),
  onHoverEnd: () => markSearchBar(false),
  onFocus: () => markSearchBar(true),
  onBlur: () => markSearchBar(false),
};
