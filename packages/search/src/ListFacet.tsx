import { useDeferredValue, useMemo } from 'react';
import { useIsFetching, useSuspenseQuery } from '@tanstack/react-query';
import { isInternalUri } from '@globalise/common/uri';
import { type FacetItem, findOpenLevels, findPathIds, isFilterText } from './elasticsearch/facetItems';
import type { RecordTreeFacet, TermsFacet } from './fields/facets';
import { toRecordUri, toRowKey } from './hierarchy/paths';
import listFacetItemsQueryOptions, { listFacetItemsQueryKey } from './queries/listFacetItemsQueryOptions';
import type { GlobaliseSearchState } from './utils/getSearchState';
import { toNumberText } from './utils/pages';
import { useActiveIndex } from './utils/useActiveIndex';
import { useLatestGlobaliseSearchState } from './utils/useGlobaliseSearchState';
import Facet from './Facet';
import FacetTree from './FacetTree';
import NoFacetValues from './NoFacetValues';
import classes from './ListFacet.module.css';

// A value that names a record of ours has a card: by the address of the record, by its id in its
// index (a concept scheme), or by the way to it (a level of a tree). A place outside the
// gazetteer, which is an address at GeoNames, has none
const toValueUri = (item: FacetItem) => (isInternalUri(item.id) ? item.id : toRecordUri(item.id));

type ListFacetProps = {
  // The values of a field, or records in their hierarchy: those have levels below them
  facet: TermsFacet | RecordTreeFacet;
  // The key of the facet in the url
  stateKey: string;
  // The text of the search field above the facets: only the values with it are listed
  filter: string;
};

/**
 * A facet whose values are a list: the selected values, and then the ones with the most results.
 * The values of a tree of records each have what is below them, to open. The list is as high as
 * a part of the panel at most, and scrolls in that frame (FacetTree.module.css).
 */
export default function ListFacet(props: ListFacetProps) {
  const activeIndex = useActiveIndex();
  const isFetching = useIsFetching({ queryKey: listFacetItemsQueryKey(activeIndex, props.facet.key) }) > 0;

  return (
    <Facet label={props.facet.label} isPending={isFetching}>
      <ListFacetItems {...props}/>
    </Facet>
  );
}

function ListFacetItems(props: ListFacetProps) {
  // While the spelling variants of a new query load, the list of the search before stays
  const searchState = useLatestGlobaliseSearchState();
  return searchState ? <ListedValues {...props} searchState={searchState}/> : null;
}

function ListedValues({ facet, stateKey, filter, searchState }: ListFacetProps & { searchState: GlobaliseSearchState }) {
  const activeIndex = useActiveIndex();
  // Deferred: the list that is shown stays until the list for the new search or text is there
  const text = useDeferredValue(filter);
  const { data: { items, total } } = useSuspenseQuery(listFacetItemsQueryOptions(activeIndex, facet, useDeferredValue(searchState), text));
  const isTree = facet.type === 'recordTree';
  // A searched tree is open down to what was found; a small tree is open altogether. From there
  // it can be closed and opened
  const openAtFirst = useMemo(() => {
    if (!isTree) {
      return undefined;
    }
    return isFilterText(text) ? findPathIds(items) : findOpenLevels(items);
  }, [isTree, items, text]);

  if (items.length === 0) {
    return <NoFacetValues filter={filter}/>;
  }

  return (
    <>
      {isTree
        // The key: a tree with other levels open at first is another tree. A record with two ways
        // to it has two rows, which are ticked together. A searched tree is what was found of it:
        // its items say so (`partial`), and the ticks know that such an item is more than its rows
        ? <FacetTree key={`${text.trim()}|${openAtFirst?.join(' ')}`} label={facet.label} stateKey={stateKey} items={items}
          openAtFirst={openAtFirst} toKey={toRowKey} toRecordUri={toValueUri}/>
        : <FacetTree label={facet.label} stateKey={stateKey} items={items}
          toRecordUri={facet.values === 'names' ? undefined : toValueUri}/>}

      {/* Every listed value is in the list, which scrolls in its own frame. A facet with more
          values than a list holds says so, and where to find the others */}
      {total > items.length && (
        <p className={classes.note} data-test="facet-more">
          The {toNumberText(items.length)} of {toNumberText(total)} with the most results. Search the filters to find others.
        </p>
      )}
    </>
  );
}
