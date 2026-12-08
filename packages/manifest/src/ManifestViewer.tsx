'use client';

import { memo, useMemo } from 'react';
import { setSelectedCanvas } from '@globalise/common/document';
import { useInitCanvases } from '@globalise/common/document/browser';
import { useSyncSelectedDocument } from '@globalise/metadata';
import { ManifestCanvasNavigation, ManifestLayout, type ManifestViewerComponents, ManifestViewerComponentsContext, NavigateSearchHits } from './layout';
import { ManifestFacsimileViewer } from './facsimile/ManifestFacsimileViewer';
import { ManifestTranscriptionViewer } from './transcription/ManifestTranscriptionViewer';

export type ManifestViewerProps = ManifestViewerComponents & { showSearchHitNavigation?: boolean };

export function ManifestViewer(
  { topLeft, share, showSearchHitNavigation = true }: ManifestViewerProps,
) {

  const components = useMemo(
    () => ({ topLeft, share }),
    [topLeft, share],
  );

  return (
    <ManifestViewerComponentsContext value={components}>
      <StableManifestViewer showSearchHitNavigation={showSearchHitNavigation} />
    </ManifestViewerComponentsContext>
  );
}

/**
 * Stable wrapper preventing any additional rerendering of heavy viewers
 * Changing components reach their location via {@link ManifestViewerComponentsContext}.
 */
const StableManifestViewer = memo(function StableManifestViewer({ showSearchHitNavigation }: { showSearchHitNavigation: boolean }) {
  const isInitCanvases = useInitCanvases();
  useSyncSelectedDocument();

  if (!isInitCanvases) {
    return null;
  }

  return (
    <ManifestLayout
      scan={
        <ManifestFacsimileViewer 
          onCanvasChange={(id) => setSelectedCanvas(id, 'facsimile')} 
        />
      }
      transcription={
        <ManifestTranscriptionViewer 
          onCanvasChange={(id) => setSelectedCanvas(id, 'transcription')} 
        />
      }
      bottom={
        <>
          <ManifestCanvasNavigation />
          {showSearchHitNavigation && <NavigateSearchHits />}
        </>
      }
    />
  );
});
