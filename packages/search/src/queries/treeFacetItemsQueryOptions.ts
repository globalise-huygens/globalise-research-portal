import { queryOptions } from '@tanstack/react-query';
import { withoutFacet } from '../elasticsearch/facetFilters';
import type { FacetItem } from '../elasticsearch/facetItems';
import hierarchyFacetItems from '../elasticsearch/hierarchyFacetItems.server';
import type { HierarchyFacet } from '../fields/facets';
import type { GlobaliseSearchState } from '../utils/getSearchState';
import { askedWithinTimeLimit, withinTimeLimit } from './withinTimeLimit';
import type { IndexKey } from '../indices';

/** The tree of a hierarchy facet for a search: the paths of the index, such as those of the archive */
export default function treeFacetItemsQueryOptions(index: IndexKey, facet: HierarchyFacet, state: GlobaliseSearchState) {
  // Without the values of this facet: its tree shows every value, with the filters of the other facets
  const facets = withoutFacet(state.facets, facet.key);
  const search = { index, key: facet.key, query: state.query, facets, queryExpansions: state.queryExpansions };

  return queryOptions({
    queryKey: [...treeFacetItemsQueryKey(index, facet.key), state.query, facets, state.queryExpansions],
    staleTime: 1000 * 60 * 5, // 5 minutes
    ...askedWithinTimeLimit,
    queryFn: () => withinTimeLimit((signal): Promise<FacetItem[]> =>
      hierarchyFacetItems({ data: search, signal }).then((response) => response.json())),
  });
}

export const treeFacetItemsQueryKey = (index: IndexKey, key: string) => ['tree', index, key];
