import {
  findByPath,
  getContent,
  isClassifiedAs,
  label,
  type LinkedArtNode,
} from '@globalise/common';
import type { CanvasId } from '@globalise/common/document';
import { createCanvasId, parseCanvasName } from '@globalise/common/uri';

const translation = 'http://vocab.getty.edu/aat/300027389';

export function findTranslation(
  document: LinkedArtNode,
  canvasId: CanvasId,
): string | undefined {
  const page = findByPath(document, ['part'])
    .find((part) => showsCanvas(part, canvasId));
  if (!page) {
    return undefined;
  }
  const found = findByPath(page, ['carries', 'referred_to_by'])
    .find((text) => isClassifiedAs(text, translation));
  return found && getContent(found);
}

function showsCanvas(page: LinkedArtNode, canvasId: CanvasId): boolean {
  return findByPath(page, ['shows', 'digitally_shown_by'])
    .some((image) => toCanvasId(label(image)) === canvasId);
}

function toCanvasId(scanName: string): CanvasId | undefined {
  const page = parseCanvasName(scanName);
  return page && createCanvasId(page);
}
