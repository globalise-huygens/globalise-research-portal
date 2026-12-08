import { useEffect, useState } from 'react';
import { findScroller, stickyChange } from './useStickyHeights';

/**
 * Where the top of a panel that sticks under the search bar and the tabs is in the view, as
 * `--panel-top` on the place that the panel is in: so far down the view as the place is, and no
 * higher than where the panel sticks (under `--bar-offset` and `--tabs-offset`). With it the panel is as high as the rest of the view, also
 * before the page has scrolled so far that the panel sticks: its end is always on the screen.
 * Returns the ref of the place.
 */
export function useTopInView(): (element: HTMLElement | null) => void {
  const [place, setPlace] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (!place) {
      return undefined;
    }
    const scroller = findScroller(place);
    const scrolls: HTMLElement | Window = scroller ?? window;
    const page = place.closest<HTMLElement>('[data-sticky-page]');
    let frame = 0;
    // Both are lengths in pixels, which the page sets (useStickyHeights.ts); their sum is a formula in CSS
    const read = (name: string) => Number.parseFloat(getComputedStyle(place).getPropertyValue(name)) || 0;
    const update = () => {
      const sticksAt = read('--bar-offset') + read('--tabs-offset');
      const top = place.getBoundingClientRect().top - (scroller?.getBoundingClientRect().top ?? 0);
      place.style.setProperty('--panel-top', `${Math.max(sticksAt, Math.round(top))}px`);
    };
    // After the page has followed the scrolling: it may hide its bars with it
    const later = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    };
    const observer = new ResizeObserver(later);
    observer.observe(scroller ?? document.documentElement);
    scrolls.addEventListener('scroll', later, { passive: true });
    page?.addEventListener(stickyChange, later);
    update();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      scrolls.removeEventListener('scroll', later);
      page?.removeEventListener(stickyChange, later);
    };
  }, [place]);

  return setPlace;
}
