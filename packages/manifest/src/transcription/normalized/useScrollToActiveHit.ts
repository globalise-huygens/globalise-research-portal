import { RefObject, useEffect, useRef } from 'react';
import type { FlatIndexLocationWithAlign, VirtuosoHandle } from 'react-virtuoso';
import { useActiveHitIndex } from '@globalise/common/document';
import { canvasIndexSelector, getCanvasIndex } from '../common/canvasIndexAttribute.ts';

export function useScrollToActiveHit(
  virtuosoRef: RefObject<VirtuosoHandle | null>,
  scrollerRef: RefObject<HTMLElement | null>,
) {
  const activeHitIndex = useActiveHitIndex();
  const lastScrolledHitIndex = useRef<number | null>(null);

  function scrollToActiveHit() {
    if(!scrollerRef.current) {
      return;
    }
    const isAtActive = activeHitIndex === lastScrolledHitIndex.current;
    if (isAtActive) {
      return;
    }
    const location = findActiveHitLocation(scrollerRef.current);
    if (location) {
      lastScrolledHitIndex.current = activeHitIndex;
      virtuosoRef.current?.scrollToIndex(location);
    }
  }

  useEffect(scrollToActiveHit, [activeHitIndex, scrollerRef, virtuosoRef]);

  return scrollToActiveHit;
}

function findActiveHitLocation(
  scroller: HTMLElement,
): FlatIndexLocationWithAlign | null {
  const activeHit = scroller.querySelector('.active-hit');
  const canvas = activeHit?.closest<HTMLElement>(canvasIndexSelector);
  const index = canvas ? getCanvasIndex(canvas) : null;
  if (!activeHit || !canvas || index === null) {
    return null;
  }
  const hitTop = activeHit.getBoundingClientRect().top;
  const canvasTop = canvas.getBoundingClientRect().top;
  const hitOffset = hitTop - canvasTop;
  const centered = hitOffset - scroller.clientHeight / 2;
  return { index, align: 'start', offset: centered };
}
