import {
  getAnnotationPages,
  loadCanvasAnnotationPages,
} from '@globalise/common/document';
import { useDiplomaticViewScale } from '@globalise/common/document';
import { useManifest } from '@knaw-huc/osd-iiif-viewer';
import { useCanvasDocuments } from '@globalise/metadata';
import { useMemo } from 'react';
import { Virtuoso } from 'react-virtuoso';
import { canvasIndexAttribute } from '../common/canvasIndexAttribute.ts';
import { type CanvasRange, useCanvasList } from '../common/useCanvasList.ts';
import { useManifestCanvases } from '../common/useManifestCanvases.ts';
import { LazyLineByLineCanvas } from './LazyLineByLineCanvas.tsx';
import { useScrollToActiveHit } from './useScrollToActiveHit.ts';

type Props = {
  showLayoutElements: boolean;
  onCanvasChange: (canvasId: string) => void;
};

export function ManifestLineByLineViewer({
  showLayoutElements,
  onCanvasChange,
}: Props) {
  const { vault } = useManifest();
  const canvases = useManifestCanvases();
  const transcriptionScale = useDiplomaticViewScale();
  const canvasDocuments = useCanvasDocuments();

  const canvasInfos = useMemo(
    () => canvases.map((canvas) => ({
      canvasId: canvas.id,
      annotationPages: getAnnotationPages(vault, canvas),
    })),
    [vault, canvases],
  );
  const canvasIds = useMemo(() => canvases.map((canvas) => canvas.id), [canvases]);

  const { virtuosoRef, scrollerRef, selectedCanvasId, listProps } =
    useCanvasList(canvasIds, onCanvasChange, loadCanvases);
  const scrollToActiveHit = useScrollToActiveHit(virtuosoRef, scrollerRef);

  function loadCanvases({ from, to }: CanvasRange) {
    for (let i = from; i <= to; i++) {
      const info = canvasInfos[i];
      if (info?.annotationPages.length) {
        void loadCanvasAnnotationPages(info.canvasId, info.annotationPages);
      }
    }
  }

  if (!canvasInfos.length) {
    return null;
  }

  return (
    <Virtuoso
      ref={virtuosoRef}
      {...listProps}
      data-test="normalized-view"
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
