import { getHighlightKeys } from './getHighlightKeys';
import {
  eventVocabulary,
  loadEventHighlightCategories,
} from './eventHighlightCategories';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cidocEntityClassificationIds,
  eventCategory,
  getEventClassCategory,
} from '@globalise/common/annotation';
import {
  setHighlightCategories,
  useHighlightCategories,
} from '@globalise/common/document';
import { thesaurusBase } from '@globalise/common/uri';
import { EntityHighlightMenu } from './EntityHighlightMenu';
import { ManifestEntityHighlightMenu } from './ManifestEntityHighlightMenu';

vi.mock('@globalise/common/document', () => ({
  setHighlightCategories: vi.fn(),
  useHighlightCategories: vi.fn(),
}));

vi.mock('./EntityHighlightMenu', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./EntityHighlightMenu')>();
  return { ...actual, EntityHighlightMenu: vi.fn(() => null) };
});

describe('ManifestEntityHighlightMenu', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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

  it('turns the all-events selection into independent class selections', () => {
    const giving = 'event-class:https://w3id.org/globalise/ontology/events/Giving';
    const taking = 'event-class:https://w3id.org/globalise/ontology/events/Taking';
    const client = new QueryClient();
    client.setQueryData(['event-highlight-categories'], [
      { id: giving, label: 'Giving' }, { id: taking, label: 'Taking' },
    ]);
    vi.mocked(useHighlightCategories).mockReturnValue(new Set([eventCategory]));
    renderToStaticMarkup(createElement(QueryClientProvider, { client }, createElement(ManifestEntityHighlightMenu)));
    const props = vi.mocked(EntityHighlightMenu).mock.lastCall?.[0];
    expect(props?.selectedKeys).toEqual(new Set([giving, taking]));
    props?.onSelectedKeysChange((current) => {
      current.delete(taking);
      return current;
    });
    expect(setHighlightCategories).toHaveBeenLastCalledWith(new Set([giving]));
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

describe('event class hierarchy', () => {
  afterEach(() => vi.unstubAllGlobals());

  function mockVocabulary(nodes: object[], concepts: object[] = []) {
    vi.stubGlobal('fetch', vi.fn((url: string) => {
      let data: object = { '@graph': nodes };
      if (url !== eventVocabulary) {
        data = { narrower: concepts };
        const concept = concepts.find((item) =>
          `${(item as { id: string }).id}.json` === url);
        if (concept) {
          data = concept;
        }
      }
      return Promise.resolve({
        ok: true,
        json: () => Promise.resolve(data),
      });
    }));
  }

  it('selects broad classes with their descendants without duplicate rows', async () => {
    mockVocabulary([
      { '@id': `${eventVocabulary}Action`, '@type': 'owl:Class',
        'rdfs:label': 'Action', 'rdfs:comment': 'An action definition.' },
      { '@id': `${eventVocabulary}Giving`, '@type': 'owl:Class',
        'rdfs:label': 'Giving',
        'rdfs:subClassOf': { '@id': `${eventVocabulary}Action` } },
      { '@id': 'https://example.org/Other', '@type': 'owl:Class' },
    ]);
    const categories = await loadEventHighlightCategories();
    expect(categories).toHaveLength(1);
    expect(categories[0].label).toBe('Action');
    expect(categories[0].previewCard).toMatchObject({
      type: 'event',
      title: 'Action',
      properties: [{ label: 'Definition', value: 'An action definition.' }],
    });
    expect(categories[0].previewCard?.openFullCardHref)
      .toBe('/content/event-ontology#Action');
    expect(categories[0].subcategories?.[0].previewCard?.openFullCardHref)
      .toBe('/content/event-ontology#Giving');
    expect(categories[0].previewCard?.openFullCardExternal).not.toBe(true);
    expect(categories[0].subcategories?.map(({ id }) => id)).toEqual([
      getEventClassCategory(`${eventVocabulary}Giving`),
    ]);
    expect(getHighlightKeys(categories[0])).toEqual([
      getEventClassCategory(`${eventVocabulary}Action`),
      getEventClassCategory(`${eventVocabulary}Giving`),
    ]);
  });

  it('flattens the generic Event root while retaining other roots', async () => {
    mockVocabulary([
      { '@id': `${eventVocabulary}Event`, '@type': 'owl:Class',
        'rdfs:label': 'Event' },
      { '@id': `${eventVocabulary}Giving`, '@type': 'owl:Class',
        'rdfs:label': 'Giving',
        'rdfs:subClassOf': { '@id': `${eventVocabulary}Event` } },
      { '@id': `${eventVocabulary}Mention`, '@type': 'owl:Class',
        'rdfs:label': 'Mention' },
    ]);
    const categories = await loadEventHighlightCategories();
    expect(categories.map(({ label }) => label)).toEqual(['Giving', 'Mention']);
    expect(categories.every(({ icon, family }) => icon && family === 'event'))
      .toBe(true);
  });

  it('groups mapped classes by their published thesaurus categories', async () => {
    const movementUri = `${thesaurusBase}1259f09e-5379-4629-beb1-0cc94fb413de`;
    const translocation = `${eventVocabulary}Translocation`;
    const arriving = `${eventVocabulary}Arriving`;
    mockVocabulary([
      { '@id': translocation, '@type': 'owl:Class',
        'rdfs:label': 'Translocation' },
      { '@id': arriving, '@type': 'owl:Class', 'rdfs:label': 'Arriving',
        'rdfs:subClassOf': { '@id': translocation } },
      { '@id': `${eventVocabulary}Mention`, '@type': 'owl:Class',
        'rdfs:label': 'Mention' },
    ], [{
      id: movementUri, type: 'Concept',
      prefLabel: [{ '@language': 'en', '@value': 'Movement & transport' }],
      definition: [{ '@language': 'en', '@value': 'Recorded definition.' }],
      narrowMatch: [translocation, arriving],
    }]);
    const categories = await loadEventHighlightCategories();
    const movement = categories[0];
    expect(movement.id).toBe(movementUri);
    expect(movement.label).toBe('Movement & transport');
    expect(movement.previewCard?.openFullCardHref)
      .toBe('/hdl:20.500.14722/thesaurus:1259f09e-5379-4629-beb1-0cc94fb413de');
    expect(movement.subcategories?.map(({ label }) => label))
      .toEqual(['Translocation']);
    expect(getHighlightKeys(movement)).toEqual([
      getEventClassCategory(translocation), getEventClassCategory(arriving),
    ]);
    expect(categories[1].label).toBe('Mention');
  });

  it('retains mapped class IDs even when ontology metadata is missing', async () => {
    const uri = `${eventVocabulary}HavingInternalState+`;
    mockVocabulary([], [{
      id: `${thesaurusBase}category`, type: 'Concept',
      prefLabel: [{ '@language': 'en', '@value': 'Recorded category' }],
      narrowMatch: [uri],
    }]);
    const categories = await loadEventHighlightCategories();
    expect(getHighlightKeys(categories[0]))
      .toEqual([getEventClassCategory(uri)]);
    expect(categories[0].subcategories?.[0].previewCard?.properties)
      .toEqual([]);
  });
});
