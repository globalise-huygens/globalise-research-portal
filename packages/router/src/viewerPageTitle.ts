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
  const pages = toPagesLabel(viewer);
  return toPageTitle(inventory, document, pages, 'Archive viewer');
}

function toPagesLabel(viewer: ViewerRef): string | undefined {
  if (isDocumentRef(viewer)) {
    return `page ${viewer.page}-${viewer.endPage}`;
  }
  if (isPageRef(viewer)) {
    return `page ${viewer.page}`;
  }
  return undefined;
}
