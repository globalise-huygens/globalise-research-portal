import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { Button } from 'react-aria-components';
import { useIsFetching, useSuspenseQuery } from '@tanstack/react-query';
import { isInternalUri } from '@globalise/common/uri';
import { type FacetItem, findOpenLevels, findPathIds, isFilterText, maxListedValues } from './elasticsearch/facetItems';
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

// As many values as a list shows at first, and as "Show more" adds
const shownAtFirst = 10;
const shownMore = 30;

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
 * The values of a tree of records each have what is below them, to open.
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
  const [wanted, setWanted] = useState(shownAtFirst);
  const moreRef = useRef<HTMLParagraphElement>(null);
  const isTree = facet.type === 'recordTree';
  // A searched tree is open down to what was found; a small tree is open altogether. From there
  // it can be closed and opened
  const openAtFirst = useMemo(() => {
    if (!isTree) {
      return undefined;
    }
    return isFilterText(text) ? findPathIds(items) : findOpenLevels(items);
  }, [isTree, items, text]);

  // The list gets shorter, so what is under it comes up, and the button that was pressed goes.
  // The line under the list stays on the screen, with the list above it, and the keyboard goes
  // on from "Show more"
  function showFewer() {
    setWanted(shownAtFirst);
    requestAnimationFrame(() => {
      moreRef.current?.scrollIntoView({ block: 'center' });
      moreRef.current?.querySelector('button')?.focus({ preventScroll: true });
    });
  }

  if (items.length === 0) {
    return <NoFacetValues filter={filter}/>;
  }

  const shown = items.slice(0, wanted);
  const canShowMore = shown.length < items.length;
  return (
    <>
      {isTree
        // The key: a tree with other levels open at first is another tree. A record with two ways
        // to it has two rows, which are ticked together. A searched tree is what was found of it:
        // its items say so (`partial`), and the ticks know that such an item is more than its rows
        ? <FacetTree key={`${text.trim()}|${openAtFirst?.join(' ')}`} label={facet.label} stateKey={stateKey} items={items} shown={shown}
          openAtFirst={openAtFirst} toKey={toRowKey} toRecordUri={toValueUri}/>
        : <FacetTree label={facet.label} stateKey={stateKey} items={items} shown={shown}
          toRecordUri={facet.values === 'names' ? undefined : toValueUri}/>}

      {total > shownAtFirst && (
        <p className={classes.more} data-test="facet-more" ref={moreRef}>
          <span>{toNumberText(shown.length)} of {toNumberText(total)}</span>
          {canShowMore && (
            <Button className={classes.button} aria-label={`Show more values of ${facet.label}`}
              onPress={() => setWanted(wanted + shownMore)}>
              Show more
            </Button>
          )}
          {wanted > shownAtFirst && (
            <Button className={classes.button} aria-label={`Show fewer values of ${facet.label}`} onPress={showFewer}>
              Show fewer
            </Button>
          )}
          {!canShowMore && total > maxListedValues && (
            <span className={classes.note}>These are the {maxListedValues} with the most results. Search above to find others.</span>
          )}
        </p>
      )}
    </>
  );
}
