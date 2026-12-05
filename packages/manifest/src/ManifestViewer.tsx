'use client';

import type { ReactNode } from 'react';
import { type CanvasId, setSelectedCanvas } from '@globalise/common/document';
import { useInitCanvases } from '@globalise/common/document/browser';
import { useSyncSelectedDocument } from '@globalise/metadata';
import { ManifestCanvasNavigation, ManifestLayout, NavigateSearchHits, type ErrorMessage, type ShareLink } from './layout';
import { ManifestFacsimileViewer } from './facsimile/ManifestFacsimileViewer';
import { ManifestTranscriptionViewer } from './transcription/ManifestTranscriptionViewer';

export type ManifestViewerProps = {
  initialCanvasId: CanvasId | null;
  topLeft?: ReactNode;
  error?: ErrorMessage;
  share?: ShareLink;
  onClose?: () => void;
  showSearchHitNavigation?: boolean;
};

export function ManifestViewer({ initialCanvasId, topLeft, error, share, onClose, showSearchHitNavigation = true }: ManifestViewerProps) {
  const isInitCanvases = useInitCanvases(initialCanvasId);
  useSyncSelectedDocument();

  if (!isInitCanvases) {
    return null;
  }

  return (
    <ManifestLayout
      shareLink={share}
      onClose={onClose}
      topLeft={topLeft}
      error={error}
      scan={<ManifestFacsimileViewer onCanvasChange={(id) => setSelectedCanvas(id, 'facsimile')} />}
      transcription={<ManifestTranscriptionViewer onCanvasChange={(id) => setSelectedCanvas(id, 'transcription')} />}
      bottom={
        <>
          <ManifestCanvasNavigation />
          {showSearchHitNavigation && <NavigateSearchHits />}
        </>
      }
    />
  );
}
