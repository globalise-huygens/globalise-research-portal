import { queryOptions } from '@tanstack/react-query';
import { withoutFacet } from '../elasticsearch/facetFilters';
import recordTreeFacetItems from '../elasticsearch/recordTreeFacetItems.server';
import termsFacetItems from '../elasticsearch/termsFacetItems.server';
import type { RecordTreeFacet, TermsFacet } from '../fields/facets';
import type { GlobaliseSearchState } from '../utils/getSearchState';
import { askedWithinTimeLimit, withinTimeLimit } from './withinTimeLimit';
import type { IndexKey } from '../indices';

/**
 * The values of a facet that is a list, for a search: the values of a field, or the first level of
 * a tree of records with what is below each. `text` is what their labels have to have: the search
 * field above the facets.
 */
export default function listFacetItemsQueryOptions(
  index: IndexKey, { key, type }: TermsFacet | RecordTreeFacet, state: GlobaliseSearchState, text: string,
) {
  // The values are counted with the filters of the other facets; those of the facet itself are
  // listed first
  const facets = withoutFacet(state.facets, key);
  const selected = state.facets?.[key] ?? [];
  const ask = type === 'recordTree' ? recordTreeFacetItems : termsFacetItems;

  return queryOptions({
    queryKey: [...listFacetItemsQueryKey(index, key), state.query, facets, state.queryExpansions, selected, text],
    staleTime: 1000 * 60 * 5, // 5 minutes
    ...askedWithinTimeLimit,
    queryFn: () => withinTimeLimit((signal) => ask({
      data: { index, key, query: state.query, facets, queryExpansions: state.queryExpansions, selected, text: text || undefined },
      signal,
    })),
  });
}

export const listFacetItemsQueryKey = (index: IndexKey, key: string) => ['list', index, key];
