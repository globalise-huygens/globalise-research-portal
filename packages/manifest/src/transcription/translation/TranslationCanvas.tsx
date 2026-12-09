import { memo } from 'react';
import { type CanvasDocuments, useCanvasTranslation } from '@globalise/metadata';
import { TranslationView } from '@globalise/plain';
import { CanvasCard, CanvasCardPlaceholder } from '../common/CanvasCard.tsx';

type Props = {
  canvasId: string;
  canvasDocuments?: CanvasDocuments;
  scale: number;
  isCurrentCanvas: boolean;
};

export const TranslationCanvas = memo(function TranslationCanvas(
  {
    canvasId,
    canvasDocuments,
    scale,
    isCurrentCanvas,
  }: Props,
) {
  const { text, isLoading, error } = useCanvasTranslation(canvasId, canvasDocuments);

  return (
    <CanvasCard
      canvasId={canvasId}
      canvasDocuments={canvasDocuments}
      isCurrentCanvas={isCurrentCanvas}
    >
      {text && (
        <div style={{ fontSize: `${scale}%` }}>
          <TranslationView text={text}/>
        </div>
      )}
      {!text && (
        <CanvasCardPlaceholder error={error} isLoading={isLoading}>
          No translation for this scan.
        </CanvasCardPlaceholder>
      )}
    </CanvasCard>
  );
});
