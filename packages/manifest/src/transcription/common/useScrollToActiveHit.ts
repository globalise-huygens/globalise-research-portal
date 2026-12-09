import { RefObject, useEffect, useRef } from 'react';
import type { VirtuosoHandle } from 'react-virtuoso';
import { isIntersecting, isContained } from '@globalise/common';
import { activeHitSelector, useActiveHitIndex } from '@globalise/common/document';
import { canvasIndexSelector, getCanvasIndex } from './canvasIndexAttribute.ts';

export function useScrollToActiveHit(
  virtuosoRef: RefObject<VirtuosoHandle | null>,
  scrollerRef: RefObject<HTMLElement | null>,
) {
  const activeHitIndex = useActiveHitIndex();
  const lastScrolledHitIndex = useRef<number | null>(null);

  useEffect(scrollToActiveHit, [activeHitIndex, scrollerRef, virtuosoRef]);

  function scrollToActiveHit() {
    const scroller = scrollerRef.current;
    if (!scroller) {
      return;
    }
    const isAtActive = activeHitIndex === lastScrolledHitIndex.current;
    if (isAtActive) {
      return;
    }
    const activeHit = scroller.querySelector<HTMLElement>(activeHitSelector);
    const canvas = activeHit?.closest<HTMLElement>(canvasIndexSelector);
    const index = canvas && getCanvasIndex(canvas);
    if (!activeHit || !canvas || index == null) {
      return;
    }
    const isCanvasVisible = isIntersecting(canvas, scroller);
    const isHitVisible = isContained(activeHit, scroller);

    // Scroll to hit only when canvas is shown but hit is not:
    if (!isCanvasVisible || isHitVisible) {
      return;
    }

    const hitTop = activeHit.getBoundingClientRect().top;
    const canvasTop = canvas.getBoundingClientRect().top;
    const hitOffset = hitTop - canvasTop;
    const centered = hitOffset - scroller.clientHeight / 2;
    lastScrolledHitIndex.current = activeHitIndex;
    virtuosoRef.current?.scrollToIndex({ index, align: 'start', offset: centered });
  }

  return scrollToActiveHit;
}
