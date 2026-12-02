import { memo, useEffect } from 'react';
import {
  loadCanvasAnnotationPages,
  useAnnotationsWithSearchHits,
  usePages,
} from '@globalise/common/document';
import type { CanvasAnnotationPage } from '@globalise/common/annotation';
import { LineByLineView } from '@globalise/plain';
import type { CanvasDocuments } from '@globalise/metadata';
import { CanvasCard, CanvasCardPlaceholder } from '../common/CanvasCard.tsx';

type Props = {
  canvasId: string;
  annotationPages: CanvasAnnotationPage[];
  canvasDocuments?: CanvasDocuments;
  scale: number;
  showLayoutElements: boolean;
  isCurrentCanvas: boolean;
};

export const LazyLineByLineCanvas = memo(function LazyLineByLineCanvas(
  {
    canvasId,
    annotationPages,
    canvasDocuments,
    scale,
    showLayoutElements,
    isCurrentCanvas,
  }: Props,
) {
  const annotations = useAnnotationsWithSearchHits(canvasId);
  const { isReady: isCanvasReady, error, hasAnnotations } = usePages(canvasId);

  useEffect(
    () => {
      if (annotationPages.length) {
        void loadCanvasAnnotationPages(canvasId, annotationPages);
      }
    },
    [canvasId, annotationPages],
  );

  const isDataReady = isCanvasReady && hasAnnotations;
  const hasAnnotationPages = !!annotationPages.length;
  const isLoading = !error && hasAnnotationPages && !isDataReady;
  const isContentReady = !error && hasAnnotationPages && isDataReady;

  return (
    <CanvasCard
      canvasId={canvasId}
      canvasDocuments={canvasDocuments}
      isCurrentCanvas={isCurrentCanvas}
    >
      {error && <CanvasCardPlaceholder color='indianred'>Error: {error}</CanvasCardPlaceholder>}
      {!hasAnnotationPages && <CanvasCardPlaceholder>No transcription</CanvasCardPlaceholder>}
      {isLoading && <CanvasCardPlaceholder>Loading...</CanvasCardPlaceholder>}
      {isContentReady && (
        <div style={{ fontSize: `${scale}%` }}>
          <LineByLineView
            canvasId={canvasId}
            annotations={annotations}
            showLayoutElements={showLayoutElements}
          />
        </div>
      )}
    </CanvasCard>
  );
});
