import {
  loadCanvasAnnotationPages,
  useHighlightedAnnotations,
  usePages,
  usePartOf,
  useActiveHitAnnotationsInDiplomatic,
  useSelectedAnnotationsInDiplomatic,
} from '@globalise/common/document';
import { DiplomaticView } from '@globalise/diplomatic';
import { memo, useCallback, useEffect, useMemo, useRef } from 'react';
import { canvasIndexAttribute } from '../common/canvasIndexAttribute.ts';
import type { CanvasDocuments } from '@globalise/metadata';
import { CanvasHeaderLabel } from '../../CanvasHeaderLabel.tsx';
import { CanvasFooterLabel } from '../../CanvasFooterLabel.tsx';
import { TranscriptionPlaceholder } from '../common/TranscriptionPlaceholder.tsx';
import { CanvasAnnotationPage } from '@globalise/common/annotation';

type Props = {
  canvasId: string;
  canvasWidth: number;
  canvasHeight: number;
  containerWidth: number;
  annotationPages: CanvasAnnotationPage[];
  canvasDocuments?: CanvasDocuments;
  index: number;
  scaleFactor: number;
  isVisible: boolean;
  isCurrent: boolean;
  isInRenderRange: boolean;
  showBlocks: boolean;
};

export const LazyDiplomaticCanvas = memo(function LazyDiplomaticCanvas({
  canvasId,
  canvasWidth,
  canvasHeight,
  annotationPages, 
  canvasDocuments,
  containerWidth,
  index,
  scaleFactor,
  isVisible,
  isCurrent,
  isInRenderRange,
  showBlocks,
}: Props) {
  const annotations = useHighlightedAnnotations(canvasId);
  const partOf = usePartOf(canvasId);
  const selectedIds = useSelectedAnnotationsInDiplomatic(canvasId);
  const selected = useMemo(
    () => selectedIds.filter((id) => annotations[id]),
    [selectedIds, annotations],
  );
  const activeHits = useActiveHitAnnotationsInDiplomatic(canvasId);
  const { isReady: isCanvasReady, error, hasAnnotations } = usePages(canvasId);
  const canvasRef = useRef<HTMLDivElement>(null);

  const scrollToActiveHit = useCallback(() => {
    if (isCurrent) {
      canvasRef.current?.querySelector('.active-hit')?.scrollIntoView({ block: 'nearest' });
    }
  }, [isCurrent]);

  useEffect(() => scrollToActiveHit(), [activeHits, isCanvasReady, hasAnnotations, isInRenderRange, containerWidth, scrollToActiveHit]);

  useEffect(() => {
    if (error && error !== 'No htr transcription') {
      console.error('Failed to load text for scan', error);
    }
  }, [canvasId, error]);

  useEffect(() => {
    if (isVisible && annotationPages.length) {
      void loadCanvasAnnotationPages(canvasId, annotationPages);
    }
  }, [isVisible, canvasId, annotationPages]);

  const width = containerWidth * scaleFactor;
  const height = (canvasHeight / canvasWidth) * width;
  const hasRenderableSize =
    Number.isFinite(width) &&
    width > 0 &&
    Number.isFinite(height) &&
    height > 0;
  const isDataReady = isCanvasReady && hasAnnotations;
  const hasNoAnnotations = !annotationPages.length;
  const isLoading = !error && !!annotationPages.length && !isDataReady;
  const isContentReady = !error && !hasNoAnnotations && isDataReady;

  return (
    <div
      ref={canvasRef}
      {...{ [canvasIndexAttribute]: index }}
      style={{
        position: 'relative',
        width,
        height,
        background: 'var(--color-parchment-50)',
        boxShadow: 'inset 0 0 0 1px var(--color-brand-white)',
        contentVisibility: 'auto',
        containIntrinsicSize: `${Math.max(Math.ceil(height), 1)}px`,
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          /**
           * Prevent browser painting all the words when a page is not in view,
           * but do show the page to prevent background flickering.
           */
          visibility: isVisible ? 'visible' : 'hidden',
        }}
      >
        {isInRenderRange && error && (
          <TranscriptionPlaceholder>
            {error === 'No htr transcription'
              ? 'No transcription for this scan.'
              : 'The text of this scan could not be loaded.'}
          </TranscriptionPlaceholder>
        )}
        {isInRenderRange && hasNoAnnotations && (
          <TranscriptionPlaceholder>
            No transcription for this scan.
          </TranscriptionPlaceholder>
        )}
        {isInRenderRange && isLoading && (
          <TranscriptionPlaceholder>
            Loading...
          </TranscriptionPlaceholder>
        )}
        {isVisible && isContentReady && partOf && hasRenderableSize && (
          <div style={{ height: '100%', width }}>
            <DiplomaticView
              id={canvasId}
              annotations={annotations}
              selected={selected}
              activeHits={activeHits}
              page={partOf}
              fit="width"
              showBlocks={showBlocks}
              showScanMargin={true}
              onRender={scrollToActiveHit}
            />
          </div>
        )}
        {isInRenderRange && (
          <>
            <CanvasHeaderLabel
              canvasId={canvasId}
              canvasDocuments={canvasDocuments}
              isCurrent={isCurrent}
            />
            <CanvasFooterLabel
              canvasDocuments={canvasDocuments}
              isCurrent={isCurrent}
            />
          </>
        )}
      </div>
    </div>
  );
});
