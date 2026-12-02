import type { CanvasAnnotationPage } from '@globalise/common/annotation';
import {
  type CanvasId,
  getAnnotationPages,
  loadCanvasAnnotationPages,
  useTranscriptionScale,
} from '@globalise/common/document';
import { useManifest } from '@knaw-huc/osd-iiif-viewer';
import { useCanvasDocuments } from '@globalise/metadata';
import { useMemo } from 'react';
import { LazyCanvasList } from '../common/LazyCanvasList.tsx';
import { useManifestCanvases } from '../common/useManifestCanvases.ts';
import { LazyLineByLineCanvas } from './LazyLineByLineCanvas.tsx';

type Props = {
  showLayoutElements: boolean;
  onCanvasChange: (canvasId: string) => void;
};

const noAnnotationPages: CanvasAnnotationPage[] = [];

export function ManifestLineByLineViewer({
  showLayoutElements,
  onCanvasChange,
}: Props) {
  const { vault } = useManifest();
  const canvases = useManifestCanvases();
  const transcriptionScale = useTranscriptionScale();
  const canvasDocuments = useCanvasDocuments();

  const annotationPages = useMemo(
    () => new Map(canvases.map((canvas) => [canvas.id, getAnnotationPages(vault, canvas)])),
    [vault, canvases],
  );

  function getPages(canvasId: CanvasId) {
    return annotationPages.get(canvasId) ?? noAnnotationPages;
  }

  function loadCanvases(canvasIds: CanvasId[]) {
    for (const canvasId of canvasIds) {
      const pages = getPages(canvasId);
      if (pages.length) {
        void loadCanvasAnnotationPages(canvasId, pages);
      }
    }
  }

  return (
    <LazyCanvasList
      data-test="normalized-view"
      onCanvasChange={onCanvasChange}
      onRangeChange={loadCanvases}
      renderCanvas={(canvasId, isCurrentCanvas) => (
        <LazyLineByLineCanvas
          canvasId={canvasId}
          annotationPages={getPages(canvasId)}
          canvasDocuments={canvasDocuments.get(canvasId)}
          scale={transcriptionScale}
          showLayoutElements={showLayoutElements}
          isCurrentCanvas={isCurrentCanvas}
        />
      )}
    />
  );
}
