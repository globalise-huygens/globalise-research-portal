import type { CanvasId } from '@globalise/common/document';
import { useInitialCanvasId, useSelectedCanvas } from '@globalise/common/document';
import { useEffect, useRef } from 'react';
import type { VirtuosoHandle, VirtuosoProps } from 'react-virtuoso';
import { canvasIndexSelector, getCanvasIndex } from './canvasIndexAttribute.ts';

export type CanvasRange = { from: number; to: number };

const CANVAS_BUFFER_RANGE = 7;
const DEFAULT_ITEM_HEIGHT = 600;
const INCREASE_VIEWPORT_BY = 0;

export function useCanvasList(
  canvasIds: CanvasId[],
  onCanvasChange: (canvasId: CanvasId) => void,
  onRangeChange: (range: CanvasRange) => void,
) {
  const initialCanvasId = useInitialCanvasId();
  const { id: selectedCanvasId, selectedCanvasSource } = useSelectedCanvas();

  const virtuosoRef = useRef<VirtuosoHandle>(null);
  const scrollerRef = useRef<HTMLElement | null>(null);

  const lastSelectedCanvasId = useRef(selectedCanvasId);

  useEffect(scrollToSelectedCanvas, [selectedCanvasId, selectedCanvasSource]);

  function scrollToSelectedCanvas() {
    if (selectedCanvasId === lastSelectedCanvasId.current) {
      return;
    }
    lastSelectedCanvasId.current = selectedCanvasId;
    if (selectedCanvasSource === 'transcription' || !selectedCanvasId) {
      return;
    }
    const index = canvasIds.indexOf(selectedCanvasId);
    if (index === -1) {
      return;
    }
    virtuosoRef.current?.scrollToIndex({
      index,
      align: 'start',
      behavior: 'auto',
    });
  }

  function handleRangeChanged({
    startIndex,
    endIndex,
  }: {
    startIndex: number;
    endIndex: number;
  }) {
    onRangeChange({
      from: Math.max(0, startIndex - CANVAS_BUFFER_RANGE),
      to: Math.min(canvasIds.length - 1, endIndex + CANVAS_BUFFER_RANGE),
    });
  }

  useEffect(observeScroll, [onCanvasChange, canvasIds]);
  function observeScroll() {
    const scroller = scrollerRef.current;
    if (!scroller) {
      return;
    }
    let prevCanvasId: string | null = null;

    const onScroll = () => {
      const scrollerRect = scroller.getBoundingClientRect();
      const topQuarter = scrollerRect.top + scrollerRect.height * 0.25;
      const elements =
        scroller.querySelectorAll<HTMLElement>(canvasIndexSelector);
      for (const element of elements) {
        const elementBottom = element.getBoundingClientRect().bottom;
        if (elementBottom <= topQuarter) {
          continue;
        }
        const index = getCanvasIndex(element);
        if (index === null) {
          return;
        }
        const canvasId = canvasIds[index];
        if (canvasId && canvasId !== prevCanvasId) {
          prevCanvasId = canvasId;
          onCanvasChange(canvasId);
        }
        return;
      }
    };

    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', onScroll);
  }

  function handleScrollerRef(ref: HTMLElement | Window | null) {
    scrollerRef.current = ref instanceof HTMLElement ? ref : null;
  }

  const initialIndex = initialCanvasId
    ? canvasIds.indexOf(initialCanvasId)
    : 0;

  const listProps: VirtuosoProps<unknown, unknown> = {
    className: 'transcription-scroll',
    style: { height: '100%' },
    totalCount: canvasIds.length,
    defaultItemHeight: DEFAULT_ITEM_HEIGHT,
    initialTopMostItemIndex: Math.max(0, initialIndex),
    // Scroll smoother by start loading and rendering outside of viewport:
    increaseViewportBy: INCREASE_VIEWPORT_BY,
    skipAnimationFrameInResizeObserver: true,
    scrollerRef: handleScrollerRef,
    rangeChanged: handleRangeChanged,
  };

  return { virtuosoRef, scrollerRef, selectedCanvasId, listProps };
}
