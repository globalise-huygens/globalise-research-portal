import { matchUri } from '../uri/uriPatterns.ts';
import { asArray } from '../util/asArray.ts';
import { isInternalUri, parseCanvasId } from '../uri/index.ts';
import { type AnnotationResource } from '../annotation/loadAnnotationPage.ts';
import type { HtrHit } from './SearchHitSlice.ts';

function object(value: unknown): AnnotationResource | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as AnnotationResource : undefined;
}

export function referenceMatchesCanvas(uri: string, canvasId: string): boolean {
  const annotation = isInternalUri(uri) ? matchUri('annotation', uri) : undefined;
  const canvas = parseCanvasId(canvasId);
  return !!annotation && !!canvas && annotation.inventory === canvas.inventory && annotation.page === canvas.page;
}

/** Use diplomatic (HTR) offsets, which the existing viewer hit renderers expect. */
export function referenceHit(annotation: AnnotationResource, uri: string, canvasId: string): HtrHit | null {
  if (!referenceMatchesCanvas(uri, canvasId)) {
    return null;
  }
  for (const value of asArray(annotation.target)) {
    const target = object(value);
    const source = object(target?.source);
    const sourceId = typeof target?.source === 'string' ? target.source : source?.id;
    if (typeof sourceId !== 'string' || !sourceId.endsWith('#page-htr')
      || !referenceMatchesCanvas(sourceId, canvasId)) {
      continue;
    }
    for (const value of asArray(target?.selector)) {
      const selector = object(value);
      if (selector?.type !== 'TextPositionSelector') {
        continue;
      }
      const { start, end } = selector;
      if (typeof start === 'number' && typeof end === 'number'
        && Number.isSafeInteger(start) && Number.isSafeInteger(end) && start >= 0 && end > start) {
        return { id: `urn:globalise:reference-hit:${encodeURIComponent(uri)}`, canvasId, start, end, esHitIndex: 0 };
      }
    }
  }
  return null;
}

