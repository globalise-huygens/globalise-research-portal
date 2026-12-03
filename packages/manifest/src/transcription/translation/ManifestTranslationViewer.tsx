import { type CanvasId, useTranscriptionScale } from '@globalise/common/document';
import { loadCanvasTranslation, useCanvasDocuments } from '@globalise/metadata';
import { LazyCanvasList } from '../common/LazyCanvasList.tsx';
import { TranslationCanvas } from './TranslationCanvas.tsx';

type Props = {
  onCanvasChange: (canvasId: string) => void;
};

export function ManifestTranslationViewer({ onCanvasChange }: Props) {
  const transcriptionScale = useTranscriptionScale();
  const canvasDocuments = useCanvasDocuments();

  function loadTranslations(canvasIds: CanvasId[]) {
    for (const canvasId of canvasIds) {
      loadCanvasTranslation(canvasDocuments.get(canvasId));
    }
  }

  return (
    <LazyCanvasList
      data-test="translation-view"
      onCanvasChange={onCanvasChange}
      onRangeChange={loadTranslations}
      renderCanvas={(canvasId, isCurrentCanvas) => (
        <TranslationCanvas
          canvasId={canvasId}
          canvasDocuments={canvasDocuments.get(canvasId)}
          scale={transcriptionScale}
          isCurrentCanvas={isCurrentCanvas}
        />
      )}
    />
  );
}
