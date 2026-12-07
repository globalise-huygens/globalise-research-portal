import { asArray } from '../util/asArray.ts';
import { fetchJson } from '../util/fetchJson.ts';

export type AnnotationResource = Record<string, unknown>;

export function annotationPageUrl(uri: string): string {
  const url = new URL(uri);
  url.hash = '';
  return url.toString();
}

export async function loadAnnotationPage(uri: string, signal?: AbortSignal): Promise<Map<string, AnnotationResource>> {
  const page = await fetchJson<{ items?: unknown }>(uri, { signal });
  if (!page || typeof page !== 'object') {
    throw new Error('Invalid annotation page');
  }
  const items = asArray(page.items).filter((item): item is AnnotationResource =>
    !!item && typeof item === 'object' && !Array.isArray(item)
    && 'id' in item && typeof item.id === 'string' && /^https?:\/\//u.test(item.id));
  const annotations = new Map<string, AnnotationResource>();
  for (const item of items) {
    try {
      annotations.set(new URL(String(item.id)).hash, item);
    } catch {
      // A malformed identifier should not discard valid mentions on this scan.
    }
  }
  return annotations;
}
