import { RefObject, useEffect, useRef } from 'react';
import type { VirtuosoHandle } from 'react-virtuoso';
import { isContained } from '@globalise/common';
import { activeHitSelector, useActiveHitIndex } from '@globalise/common/document';
import { canvasIndexSelector, getCanvasIndex } from './canvasIndexAttribute.ts';

export function useScrollToActiveHit(
  virtuosoRef: RefObject<VirtuosoHandle | null>,
  scroller: HTMLElement | null,
) {
  const activeHitIndex = useActiveHitIndex();
  const pendingHitIndex = useRef<number | null>(null);

  useEffect(waitForActiveHit, [activeHitIndex, scroller]);

  function waitForActiveHit() {
    pendingHitIndex.current = activeHitIndex;
    if (!scroller) {
      return;
    }
    scrollToActiveHit();
    const observer = new MutationObserver(scrollToActiveHit);
    observer.observe(scroller, { childList: true, subtree: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }

  /**
   * Scroll to active hit when:
   * - the active search hit element is present
   * - virtuoso has finished measuring the height of the page
   *
   * Checking last condition prevents scrolling to the hit before virtuoso
   * has finished scrolling its 'retry' scroll, see:
   * https://github.com/petyosi/react-virtuoso/issues/1550
   */
  function scrollToActiveHit() {
    const virtuoso = virtuosoRef.current;
    if (pendingHitIndex.current === null || !virtuoso || !scroller) {
      return;
    }
    const activeHit = scroller.querySelector<HTMLElement>(activeHitSelector);
    const canvas = activeHit?.closest<HTMLElement>(canvasIndexSelector);
    const index = canvas && getCanvasIndex(canvas);
    if (!activeHit || !canvas || index == null) {
      return;
    }
    const canvasHeight = canvas.getBoundingClientRect().height;
    if (!isHeightMeasuredByVirtuoso(virtuoso, index, canvasHeight)) {
      return;
    }
    pendingHitIndex.current = null;
    if (isContained(activeHit, scroller)) {
      return;
    }
    const hitTop = activeHit.getBoundingClientRect().top;
    const canvasTop = canvas.getBoundingClientRect().top;
    const hitOffset = hitTop - canvasTop;
    const centered = hitOffset - scroller.clientHeight / 2;
    virtuoso.scrollToIndex({ index, align: 'start', offset: centered });
  }

  return scrollToActiveHit;
}

function isHeightMeasuredByVirtuoso(
  virtuoso: VirtuosoHandle,
  index: number,
  height: number,
): boolean {
  let knownHeight: number | null = null;
  virtuoso.getState(({ ranges }) => {
    const range = ranges.find(({ startIndex, endIndex }) => startIndex <= index && index <= endIndex);
    knownHeight = range?.size ?? null;
  });
  return knownHeight === Math.round(height);
}
