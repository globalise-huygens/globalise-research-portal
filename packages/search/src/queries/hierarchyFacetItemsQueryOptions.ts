import { queryOptions } from '@tanstack/react-query';
import { withoutFacet } from '../elasticsearch/facetFilters';
import hierarchyFacetItems from '../elasticsearch/hierarchyFacetItems.server';
import type { GlobaliseSearchState } from '../utils/getSearchState';
import { retryUnlessStopped } from './retryUnlessStopped';
import type { IndexKey } from '../indices';

export default function hierarchyFacetItemsQueryOptions(index: IndexKey, key: string, state: GlobaliseSearchState) {
  // Remove values this facet owns: we want all the available items of this facet with filters on the other facets
  const facets = withoutFacet(state.facets, key);

  return queryOptions({
    queryKey: [...hierarchyFacetItemsQueryKey(index, key), state.query, facets, state.queryExpansions],
    staleTime: 1000 * 60 * 5, // 5 minutes
    retry: retryUnlessStopped,
    queryFn: () => hierarchyFacetItems({
      data: { index, key, query: state.query, facets, queryExpansions: state.queryExpansions },
    }),
  });
}

export const hierarchyFacetItemsQueryKey = (index: IndexKey, key: string) => ['hierarchy', index, key];
