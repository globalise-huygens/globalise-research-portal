import { useEffect, useState } from 'react';

/**
 * Where a column sticks to the top of what it scrolls in, so that it stays in view while a longer
 * column next to it scrolls on. A column that fits stays at the top. A longer one first scrolls
 * to its end, and stays there: its end at the bottom of the view.
 */
export function toStickyTop(viewHeight: number, columnHeight: number): number {
  return Math.min(0, viewHeight - columnHeight);
}

/**
 * Keeps a column in view while the column next to it scrolls on. Gives the element its place to
 * stick as `--sticky-top`, for `position: sticky; top: var(--sticky-top)`, and follows the
 * heights of the column and of what it scrolls in. Returns the ref of the column.
 */
export function useStaysInView(): (element: HTMLElement | null) => void {
  const [column, setColumn] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!column) {
      return undefined;
    }
    const scroller = findScroller(column);
    const update = () => {
      const viewHeight = scroller?.clientHeight ?? window.innerHeight;
      column.style.setProperty('--sticky-top', `${toStickyTop(viewHeight, column.offsetHeight)}px`);
    };
    const observer = new ResizeObserver(update);
    observer.observe(column);
    observer.observe(scroller ?? document.documentElement);
    update();
    return () => observer.disconnect();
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
