import { getHighlightKeys } from './getHighlightKeys';
import { loadEventHighlightCategories } from './eventHighlightCategories';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Annotation } from '@globalise/common/annotation';
import {
  cidocEntityClassificationIds,
  eventCategory,
  getEventClassCategory,
} from '@globalise/common/annotation';
import {
  emptyAnnotationIndex,
  setHighlightCategories,
  useHighlightCategories,
  useSelectedCanvas,
} from '@globalise/common/document';
import { thesaurusBase } from '@globalise/common/uri';
import { EntityHighlightMenu } from './EntityHighlightMenu';
import { ManifestEntityHighlightMenu } from './ManifestEntityHighlightMenu';

vi.mock('@globalise/common/document', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@globalise/common/document')>();
  return {
    ...actual,
    setHighlightCategories: vi.fn(),
    useHighlightCategories: vi.fn(),
    useSelectedCanvas: vi.fn(),
  };
});

vi.mock('./EntityHighlightMenu', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./EntityHighlightMenu')>();
  return { ...actual, EntityHighlightMenu: vi.fn(() => null) };
});

describe('ManifestEntityHighlightMenu', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setCanvasEvents([]);
  });

  it('includes independent entity and event selections', () => {
    vi.mocked(useHighlightCategories).mockReturnValue(
      new Set([...cidocEntityClassificationIds, eventCategory]),
    );
    renderToStaticMarkup(createElement(QueryClientProvider, { client: new QueryClient() }, createElement(ManifestEntityHighlightMenu)));
    expect(vi.mocked(EntityHighlightMenu).mock.lastCall?.[0].selectedKeys)
      .toEqual(new Set([...cidocEntityClassificationIds, eventCategory]));

    vi.mocked(useHighlightCategories).mockReturnValue(new Set([eventCategory]));
    renderToStaticMarkup(createElement(QueryClientProvider, { client: new QueryClient() }, createElement(ManifestEntityHighlightMenu)));
    expect(vi.mocked(EntityHighlightMenu).mock.lastCall?.[0].selectedKeys)
      .toEqual(new Set([eventCategory]));
  });

  it('preserves event highlights when changing entity selections', () => {
    vi.mocked(useHighlightCategories).mockReturnValue(
      new Set([...cidocEntityClassificationIds, eventCategory]),
    );
    renderToStaticMarkup(createElement(QueryClientProvider, { client: new QueryClient() }, createElement(ManifestEntityHighlightMenu)));
    const props = vi.mocked(EntityHighlightMenu).mock.lastCall?.[0];
    expect(props).toBeDefined();

    props?.onSelectedKeysChange(new Set());
    expect(setHighlightCategories).toHaveBeenLastCalledWith(new Set());

    props?.onSelectedKeysChange((current) => {
      current.delete(cidocEntityClassificationIds[0]);
      return current;
    });
    expect(setHighlightCategories).toHaveBeenLastCalledWith(
      new Set([...cidocEntityClassificationIds.slice(1), eventCategory]),
    );
  });

  it('hides classes absent from the page, but keeps them selected', () => {
    const givingUri = 'https://w3id.org/globalise/ontology/events/Giving';
    const takingUri = 'https://w3id.org/globalise/ontology/events/Taking';
    const missingUri = 'https://w3id.org/globalise/ontology/events/AbsentFromPage';
    const giving = getEventClassCategory(givingUri);
    const taking = getEventClassCategory(takingUri);
    const missing = getEventClassCategory(missingUri);
    setCanvasEvents([givingUri, takingUri]);
    const client = new QueryClient();
    client.setQueryData(['event-highlight-categories'], [
      {
        id: `${thesaurusBase}movement`,
        label: 'Movement',
        subcategories: [
          { id: giving, highlightKey: giving, label: 'Giving' },
          { id: taking, highlightKey: taking, label: 'Taking' },
          { id: missing, highlightKey: missing, label: 'Absent From Page' },
        ],
      },
    ]);
    vi.mocked(useHighlightCategories).mockReturnValue(new Set([eventCategory]));
    renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(ManifestEntityHighlightMenu)));
    const props = vi.mocked(EntityHighlightMenu).mock.lastCall?.[0];
    const movement = props?.categories[1].subcategories?.[0];
    const visible = movement?.subcategories?.filter(({ isHidden }) => !isHidden);
    expect(visible?.map(({ label }) => label))
      .toEqual(['Page event 1', 'Page event 2']);
    expect(props?.selectedKeys).toEqual(new Set([giving, taking, missing]));
    props?.onSelectedKeysChange((current) => {
      current.delete(taking);
      return current;
    });
    expect(setHighlightCategories)
      .toHaveBeenLastCalledWith(new Set([giving, missing]));
  });

  it('hides categories without classes on the page', () => {
    const foo = getEventClassCategory('foo');
    const client = new QueryClient();
    client.setQueryData(['event-highlight-categories'], [
      { id: 'bar', label: 'Bar', subcategories: [{ id: foo, label: 'Foo' }] },
    ]);
    vi.mocked(useHighlightCategories).mockReturnValue(new Set());
    const menu = createElement(ManifestEntityHighlightMenu);
    renderToStaticMarkup(createElement(QueryClientProvider, { client }, menu));
    const props = vi.mocked(EntityHighlightMenu).mock.lastCall?.[0];
    const bar = props?.categories[1].subcategories?.[0];
    expect(bar?.isHidden).toBe(true);
  });

  it('does not select all events when the current page has no event classes', () => {
    const client = new QueryClient();
    client.setQueryData(['event-highlight-categories'], [
      { id: `${thesaurusBase}category`, label: 'Category', subcategories: [] },
    ]);
    vi.mocked(useHighlightCategories).mockReturnValue(new Set(['ner:per_name']));
    renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(ManifestEntityHighlightMenu)));
    const props = vi.mocked(EntityHighlightMenu).mock.lastCall?.[0];

    props?.onSelectedKeysChange(new Set());

    expect(setHighlightCategories).toHaveBeenLastCalledWith(new Set());
  });

  it('connects each NER classification to its concept and distinguishes location-form subjects', () => {
    vi.mocked(useHighlightCategories).mockReturnValue(new Set());
    renderToStaticMarkup(createElement(QueryClientProvider, { client: new QueryClient() }, createElement(ManifestEntityHighlightMenu)));
    const categories = vi.mocked(EntityHighlightMenu).mock.lastCall?.[0].categories[0].subcategories ?? [];
    const entries = categories.flatMap((category) =>
      category.subcategories?.length ? category.subcategories : [category],
    );
    const expected: Record<string, string> = {
      'ner:cmty_name': 'c9ab191a-f147-4e6d-aad0-cfef646f9278',
      'ner:cmty_qual': 'a3e3f6d4-f90a-4a3d-bd32-dec4ca79e713',
      'ner:cmty_quant': '958ac1ab-945b-45e6-ac01-07830f6eb750',
      'ner:date': 'a0bdd099-e91e-430b-b035-8e22d37e818f',
      'ner:doc': 'c05a9151-050e-4d47-85a8-9f0758b7556c',
      'ner:eth_rel': 'c207dd28-0b00-44b0-be2c-c810ab55fdd1',
      'ner:loc_adj': '179d998f-e0aa-41b7-ac8b-437c21d2d6de',
      'ner:loc_name': '179d998f-e0aa-41b7-ac8b-437c21d2d6de',
      'ner:org': '9046bc09-7019-4afb-9edd-7258245fcb42',
      'ner:per_attr': 'c207dd28-0b00-44b0-be2c-c810ab55fdd1',
      'ner:per_name': 'c207dd28-0b00-44b0-be2c-c810ab55fdd1',
      'ner:prf': 'c207dd28-0b00-44b0-be2c-c810ab55fdd1',
      'ner:ship': '6a88e519-f72d-4d85-8dce-13675a685048',
      'ner:ship_type': '6a88e519-f72d-4d85-8dce-13675a685048',
      'ner:status': 'c207dd28-0b00-44b0-be2c-c810ab55fdd1',
    };
    expect(entries).toHaveLength(Object.keys(expected).length);
    for (const entry of entries) {
      const id = entry.id ?? '';
      expect(entry.preview?.uri).toBe(`${thesaurusBase}${id.replace('ner:', '')}`);
      expect(entry.preview?.conceptUri).toBe(`${thesaurusBase}${expected[id]}`);
      expect(Boolean(entry.preview?.isAppellativeSubject)).toBe(id === 'ner:loc_adj');
    }

    const persons = categories.find((category) => category.id === 'persons');
    expect(persons?.preview?.conceptUri).toBeUndefined();
    expect(persons?.preview?.uri).toBe(`${thesaurusBase}${expected['ner:per_name']}`);
    expect(persons?.preview?.classificationIds).toContain('ner:per_name');
  });
});

function setCanvasEvents(eventClassUris: string[]) {
  const annotations: Record<string, Annotation> = {};
  eventClassUris.forEach((uri, index) => {
    annotations[`annotation:${index}`] = {
      id: `annotation:${index}`,
      type: 'Annotation',
      body: [{
        id: `events#event:${index}`,
        type: 'SpeechAct',
        _label: 'Event',
        classified_as: {
          id: uri,
          type: 'Type',
          _label: `Page event ${index + 1}`,
        },
      }],
      target: [],
    };
  });
  vi.mocked(useSelectedCanvas).mockReturnValue({
    isInit: true,
    id: 'canvas',
    selectedCanvasSource: 'external',
    annotations,
    indexes: emptyAnnotationIndex,
    partOf: null,
    isLoading: false,
    isReady: true,
    error: null,
  });
}

describe('event thesaurus categories', () => {
  afterEach(() => vi.unstubAllGlobals());

  function mockEventCategories(
    concepts: (Record<string, unknown> & { id: string })[],
  ) {
    const rootUri = `${thesaurusBase}cea4641a-0186-429a-8350-c8d1e101a142`;
    const rootUrl = `${rootUri}.json`;
    const conceptsByUrl = new Map(concepts.map((concept) =>
      [`${concept.id}.json`, concept]));
    const fetchMock = vi.fn((url: string) => {
      const data = url === rootUrl
        ? { narrower: concepts.map(({ id }) => ({ id })) }
        : conceptsByUrl.get(url);
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(data),
      });
    });
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  it('uses the seven thesaurus categories and their narrow matches without fetching the ontology', async () => {
    const classificationUris = Array.from({ length: 7 }, (_, index) =>
      `https://w3id.org/globalise/ontology/events/Class${index + 1}`);
    const concepts = classificationUris.map((classificationUri, index) => ({
      id: `${thesaurusBase}event-category-${index + 1}`,
      type: 'Concept',
      prefLabel: [{ '@language': 'en', '@value': `Category ${index + 1}` }],
      definition: index === 0
        ? [{ '@language': 'en', '@value': 'A category definition.' }]
        : undefined,
      narrowMatch: [index === 0
        ? { id: classificationUri, _label: 'Class One' }
        : classificationUri],
    }));
    const fetchMock = mockEventCategories(concepts);
    const categories = await loadEventHighlightCategories();
    expect(categories).toHaveLength(7);
    expect(categories.map(({ label }) => label))
      .toEqual(classificationUris.map((_, index) => `Category ${index + 1}`));
    expect(categories[0].id).toBe(`${thesaurusBase}event-category-1`);
    expect(categories[0].subcategories?.map(({ id, label }) => ({ id, label })))
      .toEqual([{
        id: getEventClassCategory(classificationUris[0]),
        label: 'Class One',
      }]);
    expect(categories[0].previewCard).toMatchObject({
      type: 'event',
      title: 'Category 1',
      properties: [{ label: 'Definition', value: 'A category definition.' }],
    });
    expect(getHighlightKeys(categories[0]))
      .toEqual([getEventClassCategory(classificationUris[0])]);
    expect(fetchMock).toHaveBeenCalledTimes(8);
    expect(fetchMock.mock.calls.map(([url]) => url))
      .toEqual([
        `${thesaurusBase}cea4641a-0186-429a-8350-c8d1e101a142.json`,
        ...concepts.map(({ id }) => `${id}.json`),
      ]);
  });
});
