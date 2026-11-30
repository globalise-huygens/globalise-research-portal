import { asArray, fetchJson, findByPath, getJsonUrl, isUrl, type LinkedArtNode } from '@globalise/common';
import { isInternalUri } from '@globalise/common/uri';

export type ReferenceResource = Record<string, unknown>;
export type EntityReference = { uri: string; collection: boolean };
export type EntityReferencePage = {
  items: ReferenceResource[];
  total?: number;
  next?: string;
  /** Both the collection and first-page URL count as visited. */
  visited: string[];
};

export function referenceResource(value: unknown): ReferenceResource | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as ReferenceResource : undefined;
}

export function referenceUri(value: unknown): string | undefined {
  const uri = typeof value === 'string' ? value : referenceResource(value)?.id;
  return typeof uri === 'string' && /^https?:\/\//u.test(uri) && isUrl(uri) ? uri : undefined;
}

export function referenceHasType(value: ReferenceResource, type: string): boolean {
  return asArray(value.type).includes(type);
}

export function getEntityReferences(entity: LinkedArtNode): EntityReference[] {
  return [...new Map(findByPath(entity, ['subject_of']).flatMap((reference) => {
    const uri = referenceUri(reference);
    return uri ? [[uri, { uri, collection: referenceHasType(reference, 'AnnotationCollection') }] as const] : [];
  })).values()];
}

// Entity collections use .json; annotation pages use their canonical URLs.
export function referenceCollectionUrl(uri: string): string {
  return isInternalUri(uri) ? getJsonUrl(uri) : uri;
}

function pageItems(page: ReferenceResource): ReferenceResource[] {
  return asArray(page.items).flatMap((item) => {
    const value = referenceResource(item);
    return value && referenceUri(value) ? [value] : [];
  });
}

async function fetchReferenceResource(uri: string, signal?: AbortSignal): Promise<ReferenceResource> {
  const value = referenceResource(await fetchJson<unknown>(uri, { signal }));
  if (!value) {
    throw new Error('Invalid reference data');
  }
  return value;
}

/** Fetch one server page, never crawl an entire annotation collection. */
export async function loadEntityReferencePage(uri: string, signal?: AbortSignal): Promise<EntityReferencePage> {
  const page = await fetchReferenceResource(uri, signal);
  const total = typeof page.total === 'number' && Number.isSafeInteger(page.total) && page.total >= 0
    ? page.total : undefined;
  const items = pageItems(page);
  const first = referenceUri(page.first);
  if (referenceHasType(page, 'AnnotationCollection') && first && !items.length && first !== uri) {
    const firstPage = await fetchReferenceResource(first, signal);
    return { items: pageItems(firstPage), total, next: referenceUri(firstPage.next), visited: [uri, first] };
  }
  return { items, total, next: referenceUri(page.next), visited: [uri] };
}

/** Cache by page, not annotation fragment, so mentions on the same scan share a request. */
export function annotationPageUrl(uri: string): string {
  const url = new URL(uri);
  url.hash = '';
  return url.toString().replace('https://id.globalise.nl/', 'https://data.globalise.huygens.knaw.nl/');
}

export async function loadAnnotationPage(uri: string, signal?: AbortSignal): Promise<Map<string, ReferenceResource>> {
  const page = await fetchReferenceResource(uri, signal);
  return new Map(pageItems(page).map((item) => [new URL(String(item.id)).hash, item]));
}

export function nextEntityReferencePage(lastPage: EntityReferencePage, pages: EntityReferencePage[]): string | undefined {
  const next = lastPage.next;
  return next && !pages.some((page) => page.visited.includes(next)) ? next : undefined;
}
