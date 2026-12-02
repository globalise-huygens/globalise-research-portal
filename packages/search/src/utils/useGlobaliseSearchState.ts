import { useMemo } from 'react';
import { useSearchState } from '@knaw-huc/faceted-search-react';
import { useTermSelection } from '../queryExpansion/TermSelectionProvider';
import getSearchState, { type GlobaliseSearchState } from './getSearchState';

/**
 * The search as the server gets it: the query, the selected facets and the selected spelling
 * variants. Undefined while the variants of the query are loading, so that the search does not run
 * twice: first without and then with them.
 */
export function useGlobaliseSearchState(): GlobaliseSearchState | undefined {
  const state = useSearchState();
  const { selectedExpansions } = useTermSelection();
  return useMemo(
    () => (selectedExpansions ? getSearchState(state, selectedExpansions) : undefined),
    [state, selectedExpansions],
  );
}
