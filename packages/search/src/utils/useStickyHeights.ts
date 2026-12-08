import { useEffect, useState } from 'react';

// The screens on which the bars hide while the page scrolls down: a phone, upright or on its side
const smallScreen = '(width < 48rem), (height < 34rem)';

// How far the page scrolls one way before the bars follow: a finger is not steady
const slack = 12;

/** Says on the page of the search that what sticks to its top has changed: its height, or whether it is hidden */
export const stickyChange = 'search-sticky-change';

/** The attribute of the page of the search while its bars are hidden */
export const barHiddenAttribute = 'data-bar-hidden';

/** The attribute of the row of the tabs, which sticks under the bar: its height is measured too */
export const stickyRowAttribute = 'data-sticky-row';

/**
 * The heights that what sticks to the top of the page needs, as CSS variables on the page of the
 * search: `--bar-height`, how high the bar is with what sticks to it (the + menu, the line that
 * reads the query); `--tabs-height`, how high the row of the tabs under it is, with the number
 * and the order of the results; and `--view-height`, how high the room is that the page scrolls
 * in. They follow the bar, which grows with its query, the row, which is one or two lines, and
 * the window.
 *
 * On a small screen the bar and the tabs take much of the view, so there they go away while the
 * page scrolls down and come back when it scrolls up: the page then has `data-bar-hidden`, and
 * the styles move them out of view (`--bar-offset` and `--tabs-offset` are 0 then; Layout.module.css). The bar stays while it
 * is marked `data-stays` (the + menu is open), and comes back when something is typed in it.
 *
 * Returns the refs of the page and of the bar, and a function that shows the bar again.
 */
export function useStickyHeights(): {
  pageRef: (element: HTMLElement | null) => void;
  barRef: (element: HTMLElement | null) => void;
  showBar: () => void;
} {
  const [page, setPage] = useState<HTMLElement | null>(null);
  const [bar, setBar] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!page || !bar) {
      return undefined;
    }
    const scroller = findScroller(page);
    const scrolls: HTMLElement | Window = scroller ?? window;
    const scrollTop = () => scroller?.scrollTop ?? window.scrollY;
    // The row of the tabs is on the page for as long as the page is
    const row = page.querySelector<HTMLElement>(`[${stickyRowAttribute}]`);
    const tell = () => page.dispatchEvent(new Event(stickyChange));

    const measure = () => {
      page.style.setProperty('--bar-height', `${bar.offsetHeight}px`);
      page.style.setProperty('--tabs-height', `${row?.offsetHeight ?? 0}px`);
      page.style.setProperty('--view-height', `${scroller?.clientHeight ?? window.innerHeight}px`);
      tell();
    };
    const setHidden = (isHidden: boolean) => {
      if (page.hasAttribute(barHiddenAttribute) !== isHidden) {
        page.toggleAttribute(barHiddenAttribute, isHidden);
        // The keyboard of a phone goes with the bar: nothing is typed in a bar that is not there
        if (isHidden && bar.contains(document.activeElement)) {
          (document.activeElement as HTMLElement).blur();
        }
        tell();
      }
    };

    // Where the page was when it last turned, or the bars last followed
    let turnedAt = scrollTop();
    let last = turnedAt;
    const follow = () => {
      const now = scrollTop();
      const goesDown = now > last;
      if (goesDown !== (last > turnedAt) && now !== last) {
        turnedAt = last;
      }
      last = now;
      if (!window.matchMedia(smallScreen).matches || bar.hasAttribute('data-stays') || now <= bar.offsetHeight) {
        setHidden(false);
      } else if (Math.abs(now - turnedAt) >= slack) {
        setHidden(goesDown);
        turnedAt = now;
      }
    };

    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    if (row) {
      observer.observe(row);
    }
    observer.observe(scroller ?? document.documentElement);
    scrolls.addEventListener('scroll', follow, { passive: true });
    measure();
    return () => {
      observer.disconnect();
      scrolls.removeEventListener('scroll', follow);
      page.removeAttribute(barHiddenAttribute);
    };
  }, [page, bar]);

  const showBar = () => {
    if (page?.hasAttribute(barHiddenAttribute)) {
      page.removeAttribute(barHiddenAttribute);
      page.dispatchEvent(new Event(stickyChange));
    }
  };

  return { pageRef: setPage, barRef: setBar, showBar };
}

/** The element that something scrolls in: the nearest one above it that scrolls */
export function findScroller(element: HTMLElement): HTMLElement | null {
  for (let above = element.parentElement; above; above = above.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(above).overflowY)) {
      return above;
    }
  }
  return null;
}
