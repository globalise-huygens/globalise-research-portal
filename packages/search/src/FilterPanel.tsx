import { type ReactNode, useId, useState } from 'react';
import { Button, Dialog, Heading, Modal, ModalOverlay } from 'react-aria-components';
import { cn, EntityTag, IconAdd, IconLeftPanelClose, IconLeftPanelOpen, IconSearch, ToolButton } from '@globalise/design';
import Facets from './Facets';
import FacetSearch, { facetSearchPlaceholder } from './FacetSearch';
import Selection from './Selection';
import { tabDefinitions } from './fields/tabs';
import { useActiveIndex } from './utils/useActiveIndex';
import { useDebounced } from './utils/useDebounced';
import { useTopInView } from './utils/useTopInView';
import classes from './FilterPanel.module.css';
import searchClasses from './Search.module.css';

// How long after the last key the values of the filters are searched
const facetSearchDelay = 250;

/**
 * The filters of the open tab, under the tabs: a panel next to the results, as the sidebar of the
 * viewer. Its heading names the tab, because a filter is of one tab; the search bar is of all of
 * them. The search field of the filters stays at the top of the panel, and the filters scroll
 * under it.
 *
 * On a phone the panel comes in from the left, over the page. Its button is at the left of the
 * search field of the filters, in a row that sticks under the search bar; the open panel has the
 * same row at its top, with the button that closes it.
 */
export default function FilterPanel({ isMobile }: { isMobile: boolean }) {
  const activeIndex = useActiveIndex();
  // The text of the search field is that of the open tab: another tab starts without
  const [search, setSearch] = useState({ tab: activeIndex, text: '' });
  const text = search.tab === activeIndex ? search.text : '';
  // Searched a moment after the last key; an emptied field, and another tab, at once
  const filter = useDebounced(text, facetSearchDelay, '');
  // On a phone: whether the panel is open, and whether its search field takes the focus
  const [drawer, setDrawer] = useState({ isOpen: false, searches: false });
  const { results } = tabDefinitions[activeIndex];
  const headingId = useId();
  const placeRef = useTopInView();
  const setText = (typed: string) => setSearch({ tab: activeIndex, text: typed });
  // The list of the filters has the tab as its key: the filters of another tab start at their top
  const heading = <><EntityTag type={tabDefinitions[activeIndex].icon} className={classes.icon}/>Filter {results}</>;

  if (!isMobile) {
    return (
      // The place of the panel next to the results, from their top to their end; the panel
      // sticks in it, and is as high as the view has room under where the place starts
      <div className={classes.place} ref={placeRef}>
        <div className={classes.panel} role="region" aria-labelledby={headingId} data-test="filters">
          <div className={classes.head}>
            <h2 id={headingId} className={classes.heading} data-test="filters-heading">{heading}</h2>
            <FacetSearch value={text} onChange={setText}/>
            <FilterLegend results={results}/>
          </div>
          <div key={activeIndex} className={classes.list}><Facets filter={filter}/></div>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className={classes.row} data-test="filters-row">
        <ToolButton size="touch" aria-label="Open filters" icon={<IconLeftPanelOpen aria-hidden="true"/>}
          onPress={() => setDrawer({ isOpen: true, searches: false })}/>
        {/* Looks as the search field of the filters, which is in the panel: it opens the panel with the field */}
        <Button className={classes.opensSearch} aria-label={facetSearchPlaceholder} data-test="open-facet-search"
          onPress={() => setDrawer({ isOpen: true, searches: true })}>
          <IconSearch aria-hidden="true"/>
          <span className={text ? undefined : classes.placeholder}>{text || facetSearchPlaceholder}</span>
        </Button>
      </div>

      <ModalOverlay isDismissable className={classes.overlay} isOpen={drawer.isOpen}
        onOpenChange={(isOpen) => setDrawer({ isOpen, searches: false })}>
        {/* The panel is drawn over the page, outside its element: it takes the colours and the
            buttons of the search itself */}
        <Modal className={cn(searchClasses.theme, classes.drawer)}>
          <Dialog className={classes.dialog}>
            {({ close }) => (
              <>
                <div className={classes.row}>
                  <ToolButton size="touch" aria-label="Close filters" icon={<IconLeftPanelClose aria-hidden="true"/>}
                    onPress={close}/>
                  <FacetSearch value={text} onChange={setText} autoFocus={drawer.searches}/>
                </div>
                <div className={classes.head}>
                  <Heading slot="title" className={classes.heading} data-test="filters-heading">{heading}</Heading>
                  <FilterLegend results={results}/>
                </div>
                <div key={activeIndex} className={classes.list}><Facets filter={filter}/></div>
                {/* What is filtered on, as on the page under the panel: the ticks are not all on
                    the screen, and some are in levels that are closed. Under the filters, so that
                    a chip that comes or goes leaves the values where they are, under the finger
                    that ticks the next one */}
                <div className={classes.selection}><Selection wraps/></div>
              </>
            )}
          </Dialog>
        </Modal>
      </ModalOverlay>
    </>
  );
}

/**
 * What the two controls of a value do, in their own look: the box filters the open tab, the +
 * writes the value in the search bar, which searches every tab.
 */
function FilterLegend({ results }: { results: string }): ReactNode {
  return (
    <p className={classes.legend} data-test="filters-legend">
      <span><span className={classes.box} aria-hidden="true"/> Tick a value to filter these {results}.</span>
      {' '}
      <span><span className={classes.plus} aria-hidden="true"><IconAdd/></span> adds it to the search bar, for every tab.</span>
    </p>
  );
}
