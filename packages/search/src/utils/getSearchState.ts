import { SearchState, FacetValues } from '@knaw-huc/faceted-search-react';
import { getQuery, TreeQuery } from '@knaw-huc/searchfield';
import { fieldRegistry } from '../fields/fieldRegistry';
import { defaultTab, type Tab } from '../fields/tabs';
import type { QueryExpansions } from '../indices/indexTypes';
import { toTabFacets } from './tabFacets';

export type GlobaliseSearchState = {
  query?: TreeQuery;
  facets?: FacetValues;
  // The selected spelling variants per word or phrase of the query
  queryExpansions?: QueryExpansions;
};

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
    query: getQuery(state.query ?? '', { fields: fieldRegistry }).query ?? undefined,
    facets: state.facetValues,
    queryExpansions,
  };
}
