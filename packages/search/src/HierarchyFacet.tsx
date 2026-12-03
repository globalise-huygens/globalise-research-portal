import { useCallback, useDeferredValue, useMemo } from 'react';
import { useIsFetching, useSuspenseQuery } from '@tanstack/react-query';
import { type FacetItem, filterTree, findOpenLevels, findPathIds, isFilterText } from './elasticsearch/facetItems';
import { type ConceptsFacet, type HierarchyFacet as HierarchyFacetDefinition, pathSeparator } from './fields/facets';
import { toConceptUri, toLastLevel, toRowKey } from './hierarchy/conceptTree';
import treeFacetItemsQueryOptions, { treeFacetItemsQueryKey } from './queries/treeFacetItemsQueryOptions';
import type { GlobaliseSearchState } from './utils/getSearchState';
import { useLatestGlobaliseSearchState } from './utils/useGlobaliseSearchState';
import { useActiveIndex } from './utils/useActiveIndex';
import { toPill } from './suggestions/pillText';
import Facet from './Facet';
import FacetTree from './FacetTree';
import NoFacetValues from './NoFacetValues';

const toItemUri = (item: FacetItem) => toConceptUri(item.id);

type HierarchyFacetProps = {
  // Paths of the index, or concepts in the hierarchy of the thesaurus
  facet: HierarchyFacetDefinition | ConceptsFacet;
  // The key of the facet in the url
  stateKey: string;
  // The text of the search field above the facets: only the values with it are shown
  filter: string;
};

/** A facet whose values are in a hierarchy: a tree with the number of results per level */
export default function HierarchyFacet(props: HierarchyFacetProps) {
  const activeIndex = useActiveIndex();
  const isFetching = useIsFetching({ queryKey: treeFacetItemsQueryKey(activeIndex, props.facet.key) }) > 0;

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
  const { data: items } = useSuspenseQuery(treeFacetItemsQueryOptions(activeIndex, facet, useDeferredValue(searchState)));
  // The whole tree is here, so it is searched here
  const shown = useMemo(() => filterTree(items, filter), [items, filter]);
  // A searched tree is open down to what was found; a small tree is open altogether. From there
  // it can be closed and opened
  const openAtFirst = useMemo(
    () => (isFilterText(filter) ? findPathIds(shown, filter) : findOpenLevels(shown)),
    [shown, filter],
  );
  const toItemPill = useCallback((item: FacetItem) => {
    // A concept scheme, the first level of some trees, is no concept. And a pill of a concept
    // is also every concept below it, which the row of a level itself is not
    const isScheme = facet.type === 'concepts' && facet.fromSchemes && !item.id.includes(pathSeparator);
    const isOwnRow = facet.type === 'concepts' && item.id.endsWith(pathSeparator);
    if (!facet.pill || isScheme || isOwnRow) {
      return undefined;
    }
    // The pill of a part of the archive is its whole path; that of a concept the concept itself
    const id = facet.type === 'hierarchy' && facet.pillOfPath ? item.id : toLastLevel(item.id);
    return toPill(facet.pill, id, item.label);
  }, [facet]);

  // The levels of the archive are no records; the document types are concepts, as the values of
  // a tree of concepts are
  const hasRecords = facet.type === 'concepts' || facet.ofConcepts === true;

  if (shown.length === 0) {
    return <NoFacetValues filter={filter}/>;
  }
  return (
    // The key: a tree with other levels open at first is another tree. A large tree without a text
    // has none, so it stays as it was opened by hand, also after another search
    <FacetTree key={`${filter.trim()}|${openAtFirst.join(' ')}`} label={facet.label} stateKey={stateKey} items={items} shown={shown}
      openAtFirst={openAtFirst} toPill={toItemPill} toKey={facet.type === 'concepts' ? toRowKey : undefined}
      toRecordUri={hasRecords ? toItemUri : undefined}/>
  );
}
