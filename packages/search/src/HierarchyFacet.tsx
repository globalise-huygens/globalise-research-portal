import { useCallback, useDeferredValue, useMemo } from 'react';
import { useIsFetching, useSuspenseQuery } from '@tanstack/react-query';
import { type FacetItem, filterTree, isFilterText } from './elasticsearch/facetItems';
import type { HierarchyFacet as HierarchyFacetDefinition } from './fields/facets';
import hierarchyFacetItemsQueryOptions, { hierarchyFacetItemsQueryKey } from './queries/hierarchyFacetItemsQueryOptions';
import type { GlobaliseSearchState } from './utils/getSearchState';
import { useLatestGlobaliseSearchState } from './utils/useGlobaliseSearchState';
import { useActiveIndex } from './utils/useActiveIndex';
import { toPill } from './suggestions/pillText';
import Facet from './Facet';
import FacetTree from './FacetTree';
import NoFacetValues from './NoFacetValues';

type HierarchyFacetProps = {
  facet: HierarchyFacetDefinition;
  // The key of the facet in the url
  stateKey: string;
  // The text of the search field above the facets: only the values with it are shown
  filter: string;
};

/** A facet whose values are in a hierarchy: a tree with the number of results per level */
export default function HierarchyFacet(props: HierarchyFacetProps) {
  const activeIndex = useActiveIndex();
  const isFetching = useIsFetching({ queryKey: hierarchyFacetItemsQueryKey(activeIndex, props.facet.key) }) > 0;

  return (
    <Facet label={props.facet.label} isPending={isFetching}>
      <HierarchyFacetItems {...props}/>
    </Facet>
  );
}

function HierarchyFacetItems(props: HierarchyFacetProps) {
  // The spelling variants of the query are part of the search. While they load, the tree of the
  // search before stays, as it does while the new values load
  const searchState = useLatestGlobaliseSearchState();
  return searchState ? <HierarchyFacetTree {...props} searchState={searchState}/> : null;
}

function HierarchyFacetTree({ facet, stateKey, filter, searchState }: HierarchyFacetProps & { searchState: GlobaliseSearchState }) {
  const activeIndex = useActiveIndex();
  const { data: items } = useSuspenseQuery(hierarchyFacetItemsQueryOptions(activeIndex, facet.key, useDeferredValue(searchState)));
  // The whole tree is here, so it is searched here
  const shown = useMemo(() => filterTree(items, filter), [items, filter]);
  // The whole path of a value is the id of its pill: the field of the index holds every level of it
  const { pill } = facet;
  const toItemPill = useCallback((item: FacetItem) => (pill ? toPill(pill, item.id, item.label) : undefined), [pill]);

  if (shown.length === 0) {
    return <NoFacetValues filter={filter}/>;
  }
  return <FacetTree stateKey={stateKey} items={items} shown={shown} isOpen={isFilterText(filter)} toPill={toItemPill}/>;
}
