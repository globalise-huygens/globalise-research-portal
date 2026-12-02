import { SearchState, FacetValues } from '@knaw-huc/faceted-search-react';
import { getQuery, TreeQuery } from '@knaw-huc/searchfield';
import { fieldRegistry } from '../fields/fieldRegistry';
import type { QueryExpansions } from '../indices/indexTypes';

export type GlobaliseSearchState = {
  query?: TreeQuery;
  facets?: FacetValues;
  // The selected spelling variants per word or phrase of the query
  queryExpansions?: QueryExpansions;
};

export default function getSearchState(state: SearchState, queryExpansions?: QueryExpansions): GlobaliseSearchState {
  return {
    query: getQuery(state.query ?? '', { fields: fieldRegistry }).query ?? undefined,
    facets: state.facetValues,
    queryExpansions,
  };
}
