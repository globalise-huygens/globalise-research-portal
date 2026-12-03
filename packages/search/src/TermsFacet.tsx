import { useDeferredValue, useRef, useState } from 'react';
import { Button } from 'react-aria-components';
import { useIsFetching, useSuspenseQuery } from '@tanstack/react-query';
import { isInternalUri } from '@globalise/common/uri';
import { type FacetItem, maxListedValues } from './elasticsearch/facetItems';
import type { TermsFacet as TermsFacetDefinition } from './fields/facets';
import termsFacetItemsQueryOptions, { termsFacetItemsQueryKey } from './queries/termsFacetItemsQueryOptions';
import type { GlobaliseSearchState } from './utils/getSearchState';
import { toNumberText } from './utils/pages';
import { useActiveIndex } from './utils/useActiveIndex';
import { useLatestGlobaliseSearchState } from './utils/useGlobaliseSearchState';
import Facet from './Facet';
import FacetTree from './FacetTree';
import NoFacetValues from './NoFacetValues';
import classes from './TermsFacet.module.css';

// As many values as a list shows at first, and as "Show more" adds
const shownAtFirst = 10;
const shownMore = 30;

// A value that is the address of a record of ours has a card. A place outside the gazetteer,
// which is an address at GeoNames, has none
const toRecordUri = (item: FacetItem) => (isInternalUri(item.id) ? item.id : undefined);

type TermsFacetProps = {
  facet: TermsFacetDefinition;
  // The key of the facet in the url
  stateKey: string;
  // The text of the search field above the facets: only the values with it are listed
  filter: string;
};

/** A facet whose values are a list: the selected values, and then the ones with the most results */
export default function TermsFacet(props: TermsFacetProps) {
  const activeIndex = useActiveIndex();
  const isFetching = useIsFetching({ queryKey: termsFacetItemsQueryKey(activeIndex, props.facet.key) }) > 0;

  return (
    <Facet label={props.facet.label} isPending={isFetching}>
      <TermsFacetItems {...props}/>
    </Facet>
  );
}

function TermsFacetItems(props: TermsFacetProps) {
  // While the spelling variants of a new query load, the list of the search before stays
  const searchState = useLatestGlobaliseSearchState();
  return searchState ? <TermsFacetList {...props} searchState={searchState}/> : null;
}

function TermsFacetList({ facet, stateKey, filter, searchState }: TermsFacetProps & { searchState: GlobaliseSearchState }) {
  const activeIndex = useActiveIndex();
  // Deferred: the list that is shown stays until the list for the new search or text is there
  const options = termsFacetItemsQueryOptions(activeIndex, facet.key, useDeferredValue(searchState), useDeferredValue(filter));
  const { data: { items, total } } = useSuspenseQuery(options);
  const [wanted, setWanted] = useState(shownAtFirst);
  const moreRef = useRef<HTMLParagraphElement>(null);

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
      <FacetTree label={facet.label} stateKey={stateKey} items={items} shown={shown}
        toRecordUri={facet.values === 'names' ? undefined : toRecordUri}/>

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
