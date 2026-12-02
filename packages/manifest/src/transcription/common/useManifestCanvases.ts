import { CanvasNormalized } from '@iiif/parser/presentation-3-normalized/types';
import { useManifest } from '@knaw-huc/osd-iiif-viewer';
import { useMemo } from 'react';

export function useManifestCanvases(): CanvasNormalized[] {
  const { vault, id: manifestId, isReady: isManifestReady } = useManifest();

  return useMemo(() => {
    if (!manifestId || !isManifestReady) {
      return [];
    }
    const manifest = vault.get({ id: manifestId, type: 'Manifest' });
    return manifest.items.map((item: { id: string; type: string }) => {
      const canvas: CanvasNormalized = vault.get(item);
      return canvas;
    });
  }, [vault, manifestId, isManifestReady]);
}
