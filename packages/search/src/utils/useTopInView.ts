import { useEffect, useState } from 'react';
import { findScroller, stickyChange } from './useStickyHeights';

/**
 * Where the top of a panel that sticks under the search bar and the tabs is in the view, as
 * `--panel-top` on the place that the panel is in: so far down the view as the place is, and no
 * higher than where the panel sticks (under `--bar-offset` and `--tabs-offset`). With it the panel is as high as the rest of the view, also
 * before the page has scrolled so far that the panel sticks: its end is always on the screen.
 * And `--panel-bottom`, how much of the view is under the end of the place: at the end of the
 * results the footer of the site comes up, and the panel gets shorter by that much, where it
 * would otherwise be pushed up under the tabs. Returns the ref of the place.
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
      const scrollerTop = scroller?.getBoundingClientRect().top ?? 0;
      const { top, bottom } = place.getBoundingClientRect();
      place.style.setProperty('--panel-top', `${Math.max(sticksAt, Math.round(top - scrollerTop))}px`);
      // What the view shows under the place, such as the footer of the site at the end of the results
      const viewHeight = scroller?.clientHeight ?? window.innerHeight;
      place.style.setProperty('--panel-bottom', `${Math.max(0, Math.round(viewHeight - (bottom - scrollerTop)))}px`);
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
