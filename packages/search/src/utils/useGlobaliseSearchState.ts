import { useMemo, useState } from 'react';
import { useSearchState } from '@knaw-huc/faceted-search-react';
import { useTermSelection } from '../queryExpansion/TermSelectionProvider';
import getSearchState, { getAllTabsSearchState, type GlobaliseSearchState } from './getSearchState';
import { useActiveIndex } from './useActiveIndex';
import { useCanBeSearched } from './useCanBeSearched';

/**
 * The search of the open tab as the server gets it: the query, the selected facets of the tab and
 * the selected spelling variants. Undefined while the variants of the query are loading, so that
 * the search does not run twice: first without and then with them. And undefined for a query
 * with an error, which nothing on the page searches: not the results, the facets or the tabs.
 */
export function useGlobaliseSearchState(): GlobaliseSearchState | undefined {
  const state = useSearchState();
  const tab = useActiveIndex();
  const canBeSearched = useCanBeSearched();
  const { selectedExpansions } = useTermSelection();
  return useMemo(
    () => (canBeSearched && selectedExpansions ? getSearchState(state, selectedExpansions, tab) : undefined),
    [state, canBeSearched, selectedExpansions, tab],
  );
}

/** The search of all tabs together, for their counts. Undefined as the search of one tab is */
export function useAllTabsSearchState(): GlobaliseSearchState | undefined {
  const state = useSearchState();
  const canBeSearched = useCanBeSearched();
  const { selectedExpansions } = useTermSelection();
  return useMemo(
    () => (canBeSearched && selectedExpansions ? getAllTabsSearchState(state, selectedExpansions) : undefined),
    [state, canBeSearched, selectedExpansions],
  );
}

/**
 * The search as the server gets it, and while the variants of a new query are loading the search
 * before it. For what should stay as it is until the new search can run, such as an opened facet.
 * Undefined until the first search can run, and for a query with an error: that is not waiting.
 */
export function useLatestGlobaliseSearchState(): GlobaliseSearchState | undefined {
  const searchState = useGlobaliseSearchState();
  const canBeSearched = useCanBeSearched();
  const [latest, setLatest] = useState(searchState);
  if (searchState && searchState !== latest) {
    setLatest(searchState);
  }
  return canBeSearched ? searchState ?? latest : undefined;
}
