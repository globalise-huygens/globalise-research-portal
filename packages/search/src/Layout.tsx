import {
  IconClose,
  IconLeftPanelOpen,
  ToolButton,
  useIsMobile,
} from '@globalise/design';
import {
  Dialog,
  DialogTrigger,
  Heading,
  Modal,
  ModalOverlay,
} from 'react-aria-components';
import { useCallback, useId, useState } from 'react';
import type { QueryDiagnostic } from '@knaw-huc/searchfield';
import Facets from './Facets';
import FacetSearch from './FacetSearch';
import QueryProblems from './QueryProblems';
import Selection from './Selection';
import SearchField from './SearchField';
import Results from './Results';
import ResultsHeader from './ResultsHeader';
import ResultTabs from './ResultTabs';
import { useActiveIndex } from './utils/useActiveIndex';
import { useDebounced } from './utils/useDebounced';
import { useStaysInView } from './utils/useStaysInView';
import classes from './Layout.module.css';

// How long after the last key the values of the facets are searched
const facetSearchDelay = 250;

export default function Layout({ autoFocus = false }: { autoFocus?: boolean }) {
  const isMobile = useIsMobile();
  const problemsId = useId();
  const [problems, setProblems] = useState<QueryDiagnostic[]>([]);
  // The text of the search field above the facets is that of the open tab: another tab starts without
  const activeIndex = useActiveIndex();
  const [facetSearch, setFacetSearch] = useState({ tab: activeIndex, text: '' });
  const facetText = facetSearch.tab === activeIndex ? facetSearch.text : '';
  // Searched a moment after the last key; an emptied field, and another tab, at once
  const facetFilter = useDebounced(facetText, facetSearchDelay, '');
  const facetSearchField = <FacetSearch value={facetText} onChange={(text) => setFacetSearch({ tab: activeIndex, text })}/>;
  // The bar reports its problems with every key; the page is only drawn again when the messages change
  // The facets and the results scroll with the page. The shorter of the two stays in view once
  // its end is reached, while the other scrolls on
  const facetsRef = useStaysInView();
  const resultsRef = useStaysInView();
  const showProblems = useCallback((reported: QueryDiagnostic[]) => {
    setProblems((shown) => (hasSameMessages(shown, reported) ? shown : reported));
  }, []);

  return (
    <div className={classes.search}>
      <div className={classes.searchControls}>
        <div className={classes.searchHeader}>
          <SearchField autoFocus={autoFocus} isMobile={isMobile}
            problemsId={problemsId} onProblems={showProblems} />
          {isMobile && (
            <DialogTrigger>
              <ToolButton size="touch" aria-label="Open filters"
                icon={<IconLeftPanelOpen aria-hidden="true" className={classes.opensOnTheRight} />}
              />
              <ModalOverlay isDismissable className={classes.filterOverlay}>
                <Modal className={classes.filterDrawer}>
                  <Dialog className={classes.filterDialog}>
                    {({ close }) => (
                      <>
                        <header className={classes.filterHeader}>
                          <Heading slot="title">Filters</Heading>
                          <ToolButton size="touch" aria-label="Close filters"
                            icon={<IconClose aria-hidden="true" />}
                            onPress={close}
                          />
                        </header>
                        <div className={classes.filterSearch}>{facetSearchField}</div>
                        <div className={classes.filterList}><Facets filter={facetFilter}/></div>
                      </>
                    )}
                  </Dialog>
                </Modal>
              </ModalOverlay>
            </DialogTrigger>
          )}
        </div>

        <QueryProblems id={problemsId} problems={problems} className={classes.queryProblems} />

        <div className={classes.selectionSlot}>
          <Selection/>
        </div>
      </div>

      <div className={classes.selectionSpacer} aria-hidden="true"/>

      {/* What is said about the query is above the two columns, so that the search field of the
          facets and the tabs start on one line */}
      {!isMobile && <div className={classes.resultsIntro}><ResultsHeader/></div>}

      {!isMobile && (
        <div className={classes.facets} ref={facetsRef}>
          <div className={classes.facetSearch}>{facetSearchField}</div>
          <Facets filter={facetFilter}/>
        </div>
      )}

      <div className={classes.resultList} ref={resultsRef}>
        {isMobile && <ResultsHeader/>}
        <ResultTabs>
          <Results/>
        </ResultTabs>
      </div>
    </div>
  );
}

function hasSameMessages(a: QueryDiagnostic[], b: QueryDiagnostic[]): boolean {
  return a.length === b.length && a.every(({ message }, index) => message === b[index].message);
}
