import type { CanvasId } from '@globalise/common/document';
import { useInitialCanvasId, useSelectedCanvas } from '@globalise/common/document';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Virtuoso, type VirtuosoHandle } from 'react-virtuoso';
import {
  canvasIndexAttribute,
  canvasIndexSelector,
  getCanvasIndex,
} from './canvasIndexAttribute.ts';
import { useManifestCanvases } from './useManifestCanvases.ts';
import { useScrollToActiveHit } from './useScrollToActiveHit.ts';

type Props = {
  'data-test': string;
  onCanvasChange: (canvasId: CanvasId) => void;
  onRangeChange: (canvasIds: CanvasId[]) => void;
  renderCanvas: (canvasId: CanvasId, isCurrentCanvas: boolean) => ReactNode;
};

const CANVAS_BUFFER_RANGE = 7;
const DEFAULT_ITEM_HEIGHT = 600;
const INCREASE_VIEWPORT_BY = 0;

export function LazyCanvasList({
  'data-test': dataTest,
  onCanvasChange,
  onRangeChange,
  renderCanvas,
}: Props) {
  const initialCanvasId = useInitialCanvasId();
  const { id: selectedCanvasId, selectedCanvasSource } = useSelectedCanvas();
  const lastSelectedCanvasId = useRef(selectedCanvasId);

  const canvases = useManifestCanvases();
  const canvasIds = useMemo(() => canvases.map((canvas) => canvas.id), [canvases]);

  const virtuosoRef = useRef<VirtuosoHandle>(null);

  // Store element as state to trigger useEffect when changing;
  const [scroller, setScroller] = useState<HTMLElement | null>(null);

  useEffect(scrollToSelectedCanvas, [selectedCanvasId, selectedCanvasSource, canvasIds]);
  const scrollToActiveHit = useScrollToActiveHit(virtuosoRef, scroller);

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
    const from = Math.max(0, startIndex - CANVAS_BUFFER_RANGE);
    const to = Math.min(canvasIds.length - 1, endIndex + CANVAS_BUFFER_RANGE);
    onRangeChange(canvasIds.slice(from, to + 1));
  }

  useEffect(observeScroll, [onCanvasChange, canvasIds, scroller]);
  function observeScroll() {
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
    setScroller(ref instanceof HTMLElement ? ref : null);
  }

  if (!canvasIds.length) {
    return null;
  }

  const initialIndex = initialCanvasId
    ? canvasIds.indexOf(initialCanvasId)
    : 0;

  return (
    <Virtuoso
      ref={virtuosoRef}
      data-test={dataTest}
      className="transcription-scroll"
      style={{ height: '100%' }}
      totalCount={canvasIds.length}
      defaultItemHeight={DEFAULT_ITEM_HEIGHT}
      initialTopMostItemIndex={Math.max(0, initialIndex)}
      // Scroll smoother by start loading and rendering outside of viewport:
      increaseViewportBy={INCREASE_VIEWPORT_BY}
      skipAnimationFrameInResizeObserver
      scrollerRef={handleScrollerRef}
      rangeChanged={handleRangeChanged}
      totalListHeightChanged={scrollToActiveHit}
      itemContent={(index) => (
        <div {...{ [canvasIndexAttribute]: index }}>
          {renderCanvas(canvasIds[index], canvasIds[index] === selectedCanvasId)}
        </div>
      )}
    />
  );
}
