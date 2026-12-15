import {
  isDocumentRef,
  isPageRef,
  type ViewerRef,
} from '@globalise/common/uri';
import { toPageTitle } from './pageTitle.ts';

export function getViewerPageTitle(
  viewer: ViewerRef,
  document?: string,
): string {
  const inventory = `Inventory ${viewer.inventory}`;
  const scans = toScansLabel(viewer);
  return toPageTitle(document, scans, inventory);
}

function toScansLabel(viewer: ViewerRef): string | undefined {
  if (isDocumentRef(viewer)) {
    return `Scan ${viewer.page}-${viewer.endPage}`;
  }
  if (isPageRef(viewer)) {
    return `Scan ${viewer.page}`;
  }
  return undefined;
}
