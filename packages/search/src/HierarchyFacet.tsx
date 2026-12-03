import { useCallback, useDeferredValue, useMemo } from 'react';
import { useIsFetching, useSuspenseQuery } from '@tanstack/react-query';
import { type FacetItem, filterTree, findPathIds } from './elasticsearch/facetItems';
import { type HierarchyFacet as HierarchyFacetDefinition, pathSeparator } from './fields/facets';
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
  // A searched tree is open down to what was found, and can be closed and opened from there
  const openAtFirst = useMemo(() => findPathIds(shown, filter), [shown, filter]);
  const { pill, pillOfPath } = facet;
  const toItemPill = useCallback((item: FacetItem) => {
    const id = pillOfPath ? item.id : item.id.slice(item.id.lastIndexOf(pathSeparator) + 1);
    return pill ? toPill(pill, id, item.label) : undefined;
  }, [pill, pillOfPath]);

  if (shown.length === 0) {
    return <NoFacetValues filter={filter}/>;
  }
  return (
    // The key: another text is another tree, with its own levels open; without a text the tree is as it was
    <FacetTree key={filter.trim()} label={facet.label} stateKey={stateKey} items={items} shown={shown}
      openAtFirst={openAtFirst} toPill={toItemPill}/>
  );
}
