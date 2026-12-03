import { useMemo, useState } from 'react';
import { useSearchState } from '@knaw-huc/faceted-search-react';
import { useTermSelection } from '../queryExpansion/TermSelectionProvider';
import getSearchState, { getAllTabsSearchState, type GlobaliseSearchState } from './getSearchState';
import { useActiveIndex } from './useActiveIndex';

/**
 * The search of the open tab as the server gets it: the query, the selected facets of the tab and
 * the selected spelling variants. Undefined while the variants of the query are loading, so that the search does not run
 * twice: first without and then with them.
 */
export function useGlobaliseSearchState(): GlobaliseSearchState | undefined {
  const state = useSearchState();
  const tab = useActiveIndex();
  const { selectedExpansions } = useTermSelection();
  return useMemo(
    () => (selectedExpansions ? getSearchState(state, selectedExpansions, tab) : undefined),
    [state, selectedExpansions, tab],
  );
}

/** The search of all tabs together, for their counts. Undefined while the variants are loading */
export function useAllTabsSearchState(): GlobaliseSearchState | undefined {
  const state = useSearchState();
  const { selectedExpansions } = useTermSelection();
  return useMemo(
    () => (selectedExpansions ? getAllTabsSearchState(state, selectedExpansions) : undefined),
    [state, selectedExpansions],
  );
}

/**
 * The search as the server gets it, and while the variants of a new query are loading the search
 * before it. For what should stay as it is until the new search can run, such as an opened facet.
 * Undefined until the first search can run.
 */
export function useLatestGlobaliseSearchState(): GlobaliseSearchState | undefined {
  const searchState = useGlobaliseSearchState();
  const [latest, setLatest] = useState(searchState);
  if (searchState && searchState !== latest) {
    setLatest(searchState);
  }
  return searchState ?? latest;
}
