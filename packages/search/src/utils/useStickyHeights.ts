import { useEffect, useState } from 'react';

/**
 * The heights that what sticks under the search bar needs, as CSS variables on the page of the
 * search: `--bar-height`, how high the bar is with what sticks to it (the + menu, the line that
 * reads the query), and `--view-height`, how high the room is that the page scrolls in. They
 * follow the bar, which grows with its query, and the window. Returns the refs of the page and
 * of the bar.
 */
export function useStickyHeights(): [page: (element: HTMLElement | null) => void, bar: (element: HTMLElement | null) => void] {
  const [page, setPage] = useState<HTMLElement | null>(null);
  const [bar, setBar] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!page || !bar) {
      return undefined;
    }
    const scroller = findScroller(page);
    const update = () => {
      page.style.setProperty('--bar-height', `${bar.offsetHeight}px`);
      page.style.setProperty('--view-height', `${scroller?.clientHeight ?? window.innerHeight}px`);
    };
    const observer = new ResizeObserver(update);
    observer.observe(bar);
    observer.observe(scroller ?? document.documentElement);
    update();
    return () => observer.disconnect();
  }, [page, bar]);

  return [setPage, setBar];
}

// The element that the page scrolls in: the nearest one above it that scrolls
function findScroller(element: HTMLElement): HTMLElement | null {
  for (let above = element.parentElement; above; above = above.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(above).overflowY)) {
      return above;
    }
  }
  return null;
}
