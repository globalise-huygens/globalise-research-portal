import { useEffect, useState } from 'react';
import { useManifest, useViewerStore } from '@knaw-huc/osd-iiif-viewer';
import { initCanvases } from './ManifestViewerSlice';

export function useInitCanvases(): boolean {
  const { vault, id: manifestId, isReady } = useManifest();
  const viewerStore = useViewerStore();
  const [initializedManifestId, setInitializedManifestId] = useState<string | null>(null);
  const isInitialized = isReady && initializedManifestId === manifestId;

  useEffect(initCanvasesOfManifest, [vault, viewerStore, manifestId, isReady, isInitialized]);

  function initCanvasesOfManifest() {
    if (!isReady || !manifestId || isInitialized) {
      return;
    }
    const manifest = vault.get({ id: manifestId, type: 'Manifest' });
    const canvasIds = manifest.items.map((item) => item.id);
    const loadedCanvasId = canvasIds[viewerStore.getState().currentIndex] ?? null;
    initCanvases(canvasIds, loadedCanvasId);
    setInitializedManifestId(manifestId);
  }

  return isInitialized;
}
