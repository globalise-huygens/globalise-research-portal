import { SearchState, FacetValues } from '@knaw-huc/faceted-search-react';
import { parseSearchQuery } from '../fields/parseSearchQuery';
import { TreeQuery } from '@knaw-huc/searchfield';
import { defaultTab, type Tab } from '../fields/tabs';
import type { QueryExpansions } from '../indices/indexTypes';
import { toTabFacets } from './tabFacets';

export type GlobaliseSearchState = {
  query?: TreeQuery;
  facets?: FacetValues;
  // The selected spelling variants per word of the query
  queryExpansions?: QueryExpansions;
};

/** In place of a search that can't run yet: its request is not sent (`enabled`) */
export const noSearch: GlobaliseSearchState = {};

/** The search of a tab: the query, and of the selected facets those of the tab */
export default function getSearchState(
  state: SearchState,
  queryExpansions?: QueryExpansions,
  tab: Tab = defaultTab,
): GlobaliseSearchState {
  return { ...getAllTabsSearchState(state, queryExpansions), facets: toTabFacets(state.facetValues, tab) };
}

/** The search of all tabs together, for their counts: the query, and the selected facets of every tab */
export function getAllTabsSearchState(state: SearchState, queryExpansions?: QueryExpansions): GlobaliseSearchState {
  return {
    query: parseSearchQuery(state.query ?? '').query ?? undefined,
    facets: state.facetValues,
    queryExpansions,
  };
}
