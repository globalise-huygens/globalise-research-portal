import { useEffect, useState } from 'react';

/**
 * Where a column sticks to the top of what it scrolls in, after the page has scrolled `scrolled`
 * further down (or up, when negative). A column that fits in the view stays at its top. A longer
 * one moves with the page, between its top at the top of the view and its end at the bottom of
 * it: scrolling down shows the rest of it and then keeps its end in view, scrolling up brings its
 * top back. A column that grows keeps its place.
 */
export function toStickyTop(top: number, scrolled: number, viewHeight: number, columnHeight: number): number {
  return Math.min(0, Math.max(viewHeight - columnHeight, top - scrolled));
}

/**
 * Keeps a column in view while a longer column next to it scrolls on. Gives the element its place
 * to stick as `--sticky-top`, for `position: sticky; top: var(--sticky-top)`, and follows the
 * scrolling of the page and the heights of the column and of what it scrolls in. Returns the ref
 * of the column.
 */
export function useStaysInView(): (element: HTMLElement | null) => void {
  const [column, setColumn] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!column) {
      return undefined;
    }
    const scroller = findScroller(column);
    const scrollTop = () => scroller?.scrollTop ?? window.scrollY;
    let top = 0;
    let scrolledTo = scrollTop();

    const update = () => {
      const now = scrollTop();
      const viewHeight = scroller?.clientHeight ?? window.innerHeight;
      const next = toStickyTop(top, now - scrolledTo, viewHeight, column.offsetHeight);
      scrolledTo = now;
      if (next !== top || !column.style.getPropertyValue('--sticky-top')) {
        top = next;
        column.style.setProperty('--sticky-top', `${top}px`);
      }
    };
    const observer = new ResizeObserver(update);
    observer.observe(column);
    observer.observe(scroller ?? document.documentElement);
    const scrolls: HTMLElement | Window = scroller ?? window;
    scrolls.addEventListener('scroll', update, { passive: true });
    update();
    return () => {
      observer.disconnect();
      scrolls.removeEventListener('scroll', update);
    };
  }, [column]);

  return setColumn;
}

// The element that the column scrolls in: the nearest one above it that scrolls
function findScroller(element: HTMLElement): HTMLElement | null {
  for (let above = element.parentElement; above; above = above.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(above).overflowY)) {
      return above;
    }
  }
  return null;
}
