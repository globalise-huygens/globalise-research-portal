import type { CanvasAnnotationPage } from '@globalise/common/annotation';
import {
  getAnnotationPages,
  loadCanvasAnnotationPages,
  useInitialCanvasId,
  useSelectedCanvas,
} from '@globalise/common/document';
import { useDiplomaticViewScale } from '@globalise/common/document';
import { CanvasNormalized } from '@iiif/parser/presentation-3-normalized/types';
import { useManifest } from '@knaw-huc/osd-iiif-viewer';
import { useCanvasDocuments } from '@globalise/metadata';
import { useEffect, useMemo, useRef } from 'react';
import { Virtuoso, type VirtuosoHandle } from 'react-virtuoso';
import {
  canvasIndexAttribute,
  canvasIndexSelector,
  getCanvasIndex,
} from './canvasIndexAttribute.ts';
import { LazyLineByLineCanvas } from './LazyLineByLineCanvas.tsx';
import { useScrollToActiveHit } from './useScrollToActiveHit.ts';

type CanvasInfo = {
  canvasId: string;
  annotationPages: CanvasAnnotationPage[];
};

type Props = {
  showLayoutElements: boolean;
  onCanvasChange: (canvasId: string) => void;
};

const CANVAS_BUFFER_RANGE = 7;
const DEFAULT_ITEM_HEIGHT = 600;
const INCREASE_VIEWPORT_BY = 0;

export function ManifestLineByLineViewer({
  showLayoutElements,
  onCanvasChange,
}: Props) {
  const { vault, id: manifestId, isReady: isManifestReady } = useManifest();
  const initialCanvasId = useInitialCanvasId();
  const transcriptionScale = useDiplomaticViewScale();
  const canvasDocuments = useCanvasDocuments();

  const canvasInfos: CanvasInfo[] = useMemo(() => {
    if (!manifestId || !isManifestReady) {
      return [];
    }
    const manifest = vault.get({ id: manifestId, type: 'Manifest' });
    return manifest.items.map((item: { id: string; type: string }) => {
      const canvas: CanvasNormalized = vault.get(item);
      return {
        canvasId: canvas.id,
        annotationPages: getAnnotationPages(vault, canvas),
      };
    });
  }, [vault, manifestId, isManifestReady]);

  const { id: selectedCanvasId, selectedCanvasSource } = useSelectedCanvas();

  const virtuosoRef = useRef<VirtuosoHandle>(null);
  const scrollerRef = useRef<HTMLElement | null>(null);

  const lastSelectedCanvasId = useRef(selectedCanvasId);

  useEffect(scrollToSelectedCanvas, [selectedCanvasId, selectedCanvasSource]);
  const scrollToActiveHit = useScrollToActiveHit(virtuosoRef, scrollerRef);

  function scrollToSelectedCanvas() {
    if (selectedCanvasId === lastSelectedCanvasId.current) {
      return;
    }
    lastSelectedCanvasId.current = selectedCanvasId;
    if (selectedCanvasSource === 'transcription' || !selectedCanvasId) {
      return;
    }
    const index = canvasInfos.findIndex((c) => c.canvasId === selectedCanvasId);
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
    const to = Math.min(canvasInfos.length - 1, endIndex + CANVAS_BUFFER_RANGE);
    for (let i = from; i <= to; i++) {
      const info = canvasInfos[i];
      if (info?.annotationPages.length) {
        void loadCanvasAnnotationPages(info.canvasId, info.annotationPages);
      }
    }
  }

  useEffect(observeScroll, [onCanvasChange, canvasInfos]);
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
        const info = canvasInfos[index];
        if (info && info.canvasId !== prevCanvasId) {
          prevCanvasId = info.canvasId;
          onCanvasChange(info.canvasId);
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

  if (!canvasInfos.length) {
    return null;
  }

  const initialIndex = initialCanvasId
    ? canvasInfos.findIndex((c) => c.canvasId === initialCanvasId)
    : 0;

  return (
    <Virtuoso
      ref={virtuosoRef}
      data-test="normalized-view"
      className="transcription-scroll"
      style={{ height: '100%' }}
      totalCount={canvasInfos.length}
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
          <LazyLineByLineCanvas
            canvasId={canvasInfos[index].canvasId}
            annotationPages={canvasInfos[index].annotationPages}
            canvasDocuments={canvasDocuments.get(canvasInfos[index].canvasId)}
            scale={transcriptionScale}
            showLayoutElements={showLayoutElements}
            isCurrentCanvas={selectedCanvasId === canvasInfos[index].canvasId}
          />
        </div>
      )}
    />
  );
}
