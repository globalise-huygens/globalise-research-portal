import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  annotationPageUrl, getEntityReferences, loadAnnotationPage,
  loadEntityReferencePage, nextEntityReferencePage,
} from './EntityReferenceModel.ts';

const collection = 'https://example.org/mentions';
const first = `${collection}/1`;
const second = `${collection}/2`;
const pointer = { id: 'https://example.org/entities#mention:1', type: 'Annotation' };
afterEach(() => vi.unstubAllGlobals());

function mockFetch(responses: unknown[]) {
  const fetcher = vi.fn();
  for (const response of responses) {
    fetcher.mockResolvedValueOnce(new Response(JSON.stringify(response), {
      headers: { 'Content-Type': 'application/json' },
    }));
  }
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}

describe('reference collection loading', () => {
  it('loads only the first page, retaining the total and next-page pointer', async () => {
    const fetcher = mockFetch([
      { type: ['BasicContainer', 'AnnotationCollection'], total: 970, first },
      { type: 'AnnotationPage', items: [pointer], next: second },
    ]);
    const page = await loadEntityReferencePage(collection);
    expect(page.items).toEqual([pointer]);
    expect(page.total).toBe(970);
    expect(page.next).toBe(second);
    expect(fetcher.mock.calls.map(([url]) => String(url))).toEqual([collection, first]);
  });

  it('does not fetch another page for embedded items', async () => {
    const fetcher = mockFetch([{ type: 'AnnotationCollection', items: [pointer], next: second }]);
    expect((await loadEntityReferencePage(collection)).items).toEqual([pointer]);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it('stops cyclic pagination and ignores invalid items', async () => {
    mockFetch([{ type: 'AnnotationPage', items: [null, {}, pointer], next: first }]);
    const page = await loadEntityReferencePage(first);
    expect(page.items).toEqual([pointer]);
    expect(nextEntityReferencePage(page, [page])).toBeUndefined();
    expect(nextEntityReferencePage({ ...page, next: second }, [page])).toBe(second);
  });

  it('rejects failed requests so the panel can show a retry state', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 503 })));
    await expect(loadEntityReferencePage(collection)).rejects.toThrow('503');
  });

  it('deduplicates collection references while preserving other sources', () => {
    const source = { id: collection, type: 'AnnotationCollection' };
    expect(getEntityReferences({ type: 'Place', subject_of: [source, source, { id: first, type: 'DigitalObject' }] }))
      .toEqual([{ uri: collection, collection: true }, { uri: first, collection: false }]);
  });

  it('shares one canonical annotation page across fragments and hosts', async () => {
    const id = 'https://id.globalise.nl/hdl:20.500.14722/annotations:entities:NL-HaNA_1.04.02_10071_0260#annotation:190';
    expect(annotationPageUrl(id)).toBe(annotationPageUrl(id.replace('#annotation:190', '#annotation:191').replace('id.globalise.nl', 'data.globalise.huygens.knaw.nl')));
    mockFetch([{ items: [{ id: 'https://bad url' }, { id, type: 'Annotation', body: [] }] }]);
    expect((await loadAnnotationPage(annotationPageUrl(id))).get('#annotation:190')?.id).toBe(id);
  });
});
