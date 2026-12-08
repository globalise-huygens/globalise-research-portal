import { useIsMobile } from '@globalise/design';
import { VisuallyHidden } from 'react-aria-components';
import { type CSSProperties, useCallback, useEffect, useId, useRef, useState } from 'react';
import type { QueryDiagnostic } from '@knaw-huc/searchfield';
import type { SearchFieldRef } from '@knaw-huc/searchfield/react';
import FilterPanel from './FilterPanel';
import QueryProblems from './QueryProblems';
import QueryReading, { type QueryReadingRef } from './QueryReading';
import QueryBuilder from './queryBuilder/QueryBuilder';
import QueryExpansion from './queryExpansion/QueryExpansion';
import Selection from './Selection';
import SearchField from './SearchField';
import Results from './Results';
import ResultsHeader from './ResultsHeader';
import ResultTabs from './ResultTabs';
import { useStickyHeights } from './utils/useStickyHeights';
import classes from './Layout.module.css';

const closedMenu = { isOpen: false, takesFocus: false };

// The room between the open + menu and the list of suggestions under it: the list starts at the
// line that is typed in, 14px above the end of the bar
const suggestionsGap = 18;

/**
 * The page of the search, from the top down: the search bar over the full width, with what is
 * about the query under it (the + menu, and on one line how the query is read and its spelling
 * variants; its problems); the tabs, with the number and the order of the results at the end of
 * their row; and under the tabs what belongs to the open one, its filters next to its results.
 * The bar and the row of the tabs stick to the top of the page while the results scroll.
 */
export default function Layout({ autoFocus = false }: { autoFocus?: boolean }) {
  const isMobile = useIsMobile();
  const { pageRef, barRef, showBar } = useStickyHeights();
  const problemsId = useId();
  const [problems, setProblems] = useState<QueryDiagnostic[]>([]);
  // The line under the bar reads what is in the bar. It keeps that text itself, so that the page
  // is not drawn again while the user types
  const readingId = useId();
  const readingRef = useRef<QueryReadingRef>(null);
  // The + menu folds while a value is typed in the bar: it is told what is in the bar, as the
  // line is. The bar reports with every move of the cursor too; typing is a text that is another one
  const onTypedRef = useRef<((text: string) => void) | null>(null);
  const barText = useRef<string>(undefined);
  // On a small screen the bar is away while the page scrolls down: typing brings it back
  const showBarRef = useRef(showBar);
  useEffect(() => {
    showBarRef.current = showBar;
  });
  const readText = useCallback((text: string) => {
    readingRef.current?.read(text);
    if (barText.current !== undefined && text !== barText.current) {
      onTypedRef.current?.(text);
      showBarRef.current();
    }
    barText.current = text;
  }, []);
  // The line under the bar is as wide as the bar: the list of variants opens under its middle
  const aboutQueryRef = useRef<HTMLDivElement>(null);
  const variantsRef = useRef<HTMLDivElement>(null);
  // The + menu of the bar writes in the editor of the bar. Opened with the keyboard, it takes the focus
  const editorRef = useRef<SearchFieldRef>(null);
  const menuId = useId();
  const menuRef = useRef<HTMLElement>(null);
  const [menu, setMenu] = useState(closedMenu);
  const menuHeight = useHeight(menuRef, menu.isOpen);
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
    <div className={classes.search} ref={pageRef} data-sticky-page>
      {/* The page has no heading on the screen: the bar is what it starts with */}
      <VisuallyHidden elementType="h1">Search the archives</VisuallyHidden>

      {/* The list of suggestions of the bar opens under the menu while that is open (SearchField.module.css) */}
      <div className={classes.bar} ref={barRef} data-test="search-bar" data-stays={menu.isOpen || undefined}
        style={{ '--suggestions-offset': `${menuHeight > 0 ? menuHeight + suggestionsGap : 0}px` } as CSSProperties}>
        <SearchField editorRef={editorRef} autoFocus={autoFocus} isMobile={isMobile}
          describedBy={`${readingId} ${problemsId}`} onProblems={showProblems} onText={readText}
          menu={{
            id: menuId,
            isOpen: menu.isOpen,
            onToggle: (withKeyboard) => setMenu(({ isOpen }) => ({ isOpen: !isOpen, takesFocus: withKeyboard })),
            onClose: closeMenu,
            onEscape: closeMenuWithEscape,
          }} />

        {/* The menu is right under the bar, so that it stays where it is when a problem of the
            query comes and goes */}
        <div className={classes.underBar}>
          {menu.isOpen && (
            <QueryBuilder id={menuId} ref={menuRef} autoFocus={menu.takesFocus} onTypedRef={onTypedRef}
              onEdit={(edit) => editorRef.current?.edit(edit)} onRun={runExample} onClose={leaveMenu} />
          )}
          {/* How the query is read, and at the end of the same line which variants of its words
              are searched too: both are about the query, on every tab. Where the line is too
              short for both, the variants go under the reading */}
          <div className={classes.aboutQuery} ref={aboutQueryRef}>
            <QueryReading id={readingId} ref={readingRef} />
            {!isMobile && <QueryExpansion anchorRef={aboutQueryRef}/>}
          </div>
          <QueryProblems id={problemsId} problems={problems} />
        </div>
      </div>

      {/* On a phone the variants take three lines: they are under the bar, and scroll away with
          the page, so that the bar that stays is no higher than it has to be */}
      {isMobile && <div className={classes.variants} ref={variantsRef}><QueryExpansion anchorRef={variantsRef}/></div>}

      {/* What is said about how the documents are searched */}
      <ResultsHeader/>

      <ResultTabs filters={<FilterPanel isMobile={isMobile}/>}>
        {/* The chips of the selected filters: of the open tab, so under the tabs */}
        <Selection/>
        <Results/>
      </ResultTabs>
    </div>
  );
}

// How high an element is while it is on the page, and 0 otherwise
function useHeight(ref: { current: HTMLElement | null }, isShown: boolean): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!isShown || !element) {
      return undefined;
    }
    const observer = new ResizeObserver(() => setHeight(element.offsetHeight));
    observer.observe(element);
    return () => {
      observer.disconnect();
      setHeight(0);
    };
  }, [ref, isShown]);
  return height;
}

function hasSameMessages(a: QueryDiagnostic[], b: QueryDiagnostic[]): boolean {
  return a.length === b.length && a.every(({ message }, index) => message === b[index].message);
}
