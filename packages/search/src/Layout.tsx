import {
  cn,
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
  VisuallyHidden,
} from 'react-aria-components';
import { useCallback, useId, useRef, useState } from 'react';
import type { QueryDiagnostic } from '@knaw-huc/searchfield';
import type { SearchFieldRef } from '@knaw-huc/searchfield/react';
import Facets from './Facets';
import FacetSearch from './FacetSearch';
import QueryProblems from './QueryProblems';
import QueryReading, { type QueryReadingRef } from './QueryReading';
import QueryBuilder from './queryBuilder/QueryBuilder';
import Selection from './Selection';
import SearchField from './SearchField';
import Results from './Results';
import ResultsHeader from './ResultsHeader';
import ResultTabs from './ResultTabs';
import { useActiveIndex } from './utils/useActiveIndex';
import { useDebounced } from './utils/useDebounced';
import { useStaysInView } from './utils/useStaysInView';
import classes from './Layout.module.css';
import searchClasses from './Search.module.css';

// How long after the last key the values of the facets are searched
const facetSearchDelay = 250;

const closedMenu = { isOpen: false, takesFocus: false };

export default function Layout({ autoFocus = false }: { autoFocus?: boolean }) {
  const isMobile = useIsMobile();
  const problemsId = useId();
  const [problems, setProblems] = useState<QueryDiagnostic[]>([]);
  // The line under the bar reads what is in the bar. It keeps that text itself, so that the page
  // is not drawn again while the user types
  const readingId = useId();
  const readingRef = useRef<QueryReadingRef>(null);
  const readText = useCallback((text: string) => readingRef.current?.read(text), []);
  // The + menu of the bar writes in the editor of the bar. Opened with the keyboard, it takes the focus
  const editorRef = useRef<SearchFieldRef>(null);
  const menuId = useId();
  const menuRef = useRef<HTMLElement>(null);
  const [menu, setMenu] = useState(closedMenu);
  // The text of the search field above the facets is that of the open tab: another tab starts without
  const activeIndex = useActiveIndex();
  const [facetSearch, setFacetSearch] = useState({ tab: activeIndex, text: '' });
  const facetText = facetSearch.tab === activeIndex ? facetSearch.text : '';
  // Searched a moment after the last key; an emptied field, and another tab, at once
  const facetFilter = useDebounced(facetText, facetSearchDelay, '');
  const facetSearchField = <FacetSearch value={facetText} onChange={(text) => setFacetSearch({ tab: activeIndex, text })}/>;
  // The facets and the results scroll with the page, and each stays in view while the other
  // scrolls on
  const facetsRef = useStaysInView();
  const resultsRef = useStaysInView();
  // The bar reports its problems with every key; the page is only drawn again when the messages change
  const showProblems = useCallback((reported: QueryDiagnostic[]) => {
    setProblems((shown) => (hasSameMessages(shown, reported) ? shown : reported));
  }, []);
  const closeMenu = useCallback(() => setMenu(closedMenu), []);
  // Whether the menu is open is asked of its element: the bar keeps this function as it first was
  const closeMenuWithEscape = useCallback(() => {
    const isOpen = menuRef.current !== null;
    setMenu(closedMenu);
    return isOpen;
  }, []);

  function leaveMenu() {
    closeMenu();
    editorRef.current?.focus();
  }

  // The bar searches the example, as it searches what is typed: that closes the menu
  function runExample(example: string) {
    editorRef.current?.searchFor(example);
    editorRef.current?.focus();
  }

  return (
    <div className={classes.search}>
      {/* The page has no heading on the screen: the bar is what it starts with */}
      <VisuallyHidden elementType="h1">Search the archives</VisuallyHidden>
      <div className={classes.searchControls}>
        <div className={classes.searchHeader}>
          <SearchField editorRef={editorRef} autoFocus={autoFocus} isMobile={isMobile}
            describedBy={`${readingId} ${problemsId}`} onProblems={showProblems} onText={readText}
            menu={{
              id: menuId,
              isOpen: menu.isOpen,
              onToggle: (withKeyboard) => setMenu(({ isOpen }) => ({ isOpen: !isOpen, takesFocus: withKeyboard })),
              onClose: closeMenu,
              onEscape: closeMenuWithEscape,
            }} />
          {isMobile && (
            <DialogTrigger>
              <ToolButton size="touch" aria-label="Open filters"
                icon={<IconLeftPanelOpen aria-hidden="true" className={classes.opensOnTheRight} />}
              />
              <ModalOverlay isDismissable className={classes.filterOverlay}>
                {/* The panel is drawn over the page, outside its element: it takes the colours and
                    the buttons of the search itself */}
                <Modal className={cn(searchClasses.theme, classes.filterDrawer)}>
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
                        {/* What is filtered on, as on the page under the panel: the ticks are
                            not all on the screen, and some are in levels that are closed. Under
                            the filters, so that a chip that comes or goes leaves the values
                            where they are, under the finger that ticks the next one */}
                        <div className={classes.filterSelection}><Selection wraps/></div>
                      </>
                    )}
                  </Dialog>
                </Modal>
              </ModalOverlay>
            </DialogTrigger>
          )}
        </div>

        {/* The menu is right under the bar, so that it stays where it is when a problem of the
            query comes and goes */}
        <div className={classes.underBar}>
          {menu.isOpen && (
            <QueryBuilder id={menuId} ref={menuRef} autoFocus={menu.takesFocus}
              onEdit={(edit) => editorRef.current?.edit(edit)} onRun={runExample} onClose={leaveMenu} />
          )}
          <QueryReading id={readingId} ref={readingRef} />
          <QueryProblems id={problemsId} problems={problems} />
        </div>

        <div className={classes.selectionSlot}>
          <Selection/>
        </div>
      </div>

      {/* What is said about the query, above the tabs */}
      {!isMobile && <div className={classes.resultsIntro}><ResultsHeader/></div>}

      {!isMobile && (
        <div className={classes.facets} ref={facetsRef} role="region" aria-label="Filters">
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
