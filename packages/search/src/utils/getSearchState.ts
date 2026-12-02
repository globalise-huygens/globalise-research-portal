import { SearchState, FacetValues } from '@knaw-huc/faceted-search-react';
import { getQuery, TreeQuery } from '@knaw-huc/searchfield';
import { fieldRegistry } from '../fields/fieldRegistry';

export type GlobaliseSearchState = {
  query?: TreeQuery;
  facets?: FacetValues;
};

export default function getSearchState(state: SearchState): GlobaliseSearchState {
  return {
    query: getQuery(state.query ?? '', { fields: fieldRegistry }).query ?? undefined,
    facets: state.facetValues,
  };
}
