import { createCanvasId, type ViewerRef } from '@globalise/common/uri';
import { useCanvasDocuments } from '@globalise/metadata';
import { getViewerPageTitle, usePageTitle } from '@globalise/router';

export function ViewerPageTitle({ viewer }: { viewer: ViewerRef }) {
  const canvasDocuments = useCanvasDocuments();
  const canvasId = 'page' in viewer ? createCanvasId(viewer) : undefined;
  const documents = canvasId ? canvasDocuments.get(canvasId)?.documents : [];
  const [firstDocument] = documents ?? [];
  usePageTitle(getViewerPageTitle(viewer, firstDocument?.label));
  return null;
}
