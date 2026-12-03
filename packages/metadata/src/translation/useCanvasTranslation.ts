import { loadMetadata, useMetadata } from '@globalise/common';
import type { CanvasId } from '@globalise/common/document';
import { useMemo } from 'react';
import type { CanvasDocuments } from '../toc';
import { findTranslation } from './findTranslation.ts';

export type CanvasTranslation = {
  text?: string;
  isLoading: boolean;
  error: string | null;
};

export function useCanvasTranslation(
  canvasId: CanvasId,
  canvasDocuments?: CanvasDocuments,
): CanvasTranslation {
  const documentUrl = findDocumentUrl(canvasDocuments);
  const { root, isReady, error } = useMetadata(documentUrl);
  const text = useMemo(
    () => root ? findTranslation(root, canvasId) : undefined,
    [root, canvasId],
  );
  return { text, isLoading: !!documentUrl && !isReady && !error, error };
}

export function loadCanvasTranslation(canvasDocuments?: CanvasDocuments) {
  const documentUrl = findDocumentUrl(canvasDocuments);
  if (documentUrl) {
    void loadMetadata(documentUrl);
  }
}

function findDocumentUrl(canvasDocuments?: CanvasDocuments): string | undefined {
  return canvasDocuments?.documents[0]?.metadataUrl;
}
