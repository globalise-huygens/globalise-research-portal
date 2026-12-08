import {
  type ViewerRef,
  createViewerPath,
  parseCanvasId,
  parseDocumentName,
  parseManifestId,
} from '@globalise/common/uri';
import { stringifyUrlParams } from '../params/urlParams.ts';
import type { ManifestUrlParams } from '../params/manifestUrlParams.ts';

export const defaultInventory = { inventory: '1053' };

export function toViewerHref(
  ref: ViewerRef,
  search: ManifestUrlParams,
): string {
  return `${createViewerPath(ref)}${stringifyUrlParams(search)}`;
}

export function toCanvasHref(
  canvasId: string,
  search: ManifestUrlParams,
): string | undefined {
  const page = parseCanvasId(canvasId);
  return page && toViewerHref(page, search);
}

export function toManifestHref(
  manifestId: string,
  search: ManifestUrlParams,
): string | undefined {
  const inventory = parseManifestId(manifestId);
  return inventory && toViewerHref(inventory, search);
}

export function toDocumentHref(
  documentName: string,
  search: ManifestUrlParams,
): string | undefined {
  const range = parseDocumentName(documentName);
  return range && toViewerHref(range, search);
}
