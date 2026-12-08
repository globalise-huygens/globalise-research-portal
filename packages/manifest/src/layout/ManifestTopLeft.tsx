import { useContext } from 'react';
import { ManifestViewerComponentsContext } from './ManifestViewerComponentsContext.ts';

export function ManifestTopLeft() {
  return useContext(ManifestViewerComponentsContext).topLeft;
}
