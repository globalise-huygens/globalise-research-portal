import * as common from '@globalise/common';
import { loadObjectCard } from '../CardSlice';
import { loadingRecordLabel, ObjectCardView } from '../ObjectCardView';
import { useObjectCardStore } from '../ObjectCardStore';
import { emptyCardState } from '../CardState';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { EntityPreviewCard } from '@globalise/design';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handle, idBase } from '@globalise/common/uri';
import type { LinkedArtNode } from '@globalise/common';
import { isInternalUri } from '@globalise/common/uri';
import { getResourcePreview } from './ResourcePreviewModel.ts';
import { fetchEntityResource } from './RelationValueResolver.ts';

const internalBase = 'https://data.globalise.huygens.knaw.nl/hdl:20.500.14722';
const canonicalBase = 'https://id.globalise.nl/hdl:20.500.14722';

afterEach(() => vi.unstubAllGlobals());
import {
  getOccurrenceTitle,
  OccurrenceCardBody,
  OccurrenceOverview,
} from './occurrence/OccurrenceCardBody.tsx';
import {
  ConversionCardBody,
  ConversionOverview,
  getConversionTitle,
} from './conversion/ConversionCardBody.tsx';

vi.mock('./EntityReferencePanel.tsx', () => ({
  EntityReferencePanel: () => createElement('div', null, 'References'),
}));
vi.mock('./RelationLink.tsx', () => ({
  RelationLink: ({ node }: { node: LinkedArtNode }) =>
    createElement('a', { href: node.id }, node.id),
  RelationValue: ({ node }: { node: LinkedArtNode }) =>
    createElement('span', null, node.content),
}));

vi.mock('./place/PlaceRecord.tsx', () => ({
  PlaceRecord: ({ title }: { title: string }) =>
    createElement('div', null, `${title} record`),
}));
vi.mock('./place/PlaceValues.tsx', () => ({
  PlaceValues: () => createElement('span', null, 'linked value'),
}));

describe('getResourcePreview', () => {
  it('uses the resolved preferred place name and excludes it from alternatives', () => {
    const place: LinkedArtNode = {
      type: 'Place',
      is_appellative_subject_of: [
        {
          type: 'AppellativeStatus',
          ascribes_appellation: { type: 'Name', content: 'Middelburgh' },
        },
        {
          type: 'AppellativeStatus',
          classified_as: [{ type: 'Type', id: 'http://vocab.getty.edu/aat/300404670' }],
          ascribes_appellation: { type: 'Name', content: 'Middelburg (Netherlands)' },
        },
      ],
    };
    const preview = getResourcePreview(place, `${idBase}/place:GLOB2_1912`);
    expect(preview.title).toBe('Middelburg (Netherlands)');
    expect(preview.properties).toEqual([{ label: 'Alt label', value: 'Middelburgh' }]);
  });

  it('previews a person with names and a birth date, linking to the object card', () => {
    const person = {
      type: 'Person',
      _label: 'Jan Jansz',
      identified_by: [
        { type: 'Name', content: 'Jan Jansz' },
        { type: 'Name', content: 'Johannes Janssen' },
      ],
      born: { type: 'Birth', timespan: { type: 'TimeSpan', begin_of_the_begin: '1650-03-01', end_of_the_end: '1650-03-01' } },
    } as unknown as LinkedArtNode;

    const preview = getResourcePreview(person, `${idBase}/person:Person_1`);

    expect(preview.type).toBe('person');
    expect(preview.openFullCardHref).toBe(`/${handle}/person:Person_1`);
    expect(preview.properties).toEqual([
      { label: 'Also called', value: 'Johannes Janssen' },
      { label: 'Born', value: '1650-03-01' },
    ]);
  });

  it('previews a concept with relations, linking to the external URI', () => {
    const concept = {
      type: 'Concept',
      altLabel: ['Peper'],
      definition: 'A spice.',
      broader: [{ type: 'Concept', id: 'spice' }],
    } as unknown as LinkedArtNode;
    const uri = 'https://example.org/concept/pepper';

    const preview = getResourcePreview(concept, uri, (nodes) => `${nodes.length} relation(s)`);

    expect(preview.openFullCardHref).toBe(uri);
    expect(preview.openFullCardExternal).toBe(true);
    expect(preview.properties).toEqual([
      { label: 'Definition', value: 'A spice.' },
      { label: 'Alt label', value: 'Peper' },
      { label: 'Broader', value: '1 relation(s)' },
    ]);
  });

  it('uses internal object-card links for both GLOBALISE hosts', () => {
    const resource = { type: 'Concept', prefLabel: 'A concept' } as LinkedArtNode;
    for (const base of [internalBase, canonicalBase]) {
      const uri = `${base}/thesaurus:ner`;
      const preview = getResourcePreview(resource, uri);
      expect(preview.openFullCardHref).toBe(`/${handle}/thesaurus:ner`);
      expect(preview.openFullCardExternal).toBe(false);
    }
    expect(isInternalUri('https://id.globalise.nl.example.org/concept')).toBe(false);
    expect(isInternalUri('not a URL')).toBe(false);
  });

  it('opens external preview title and action links in a new tab', () => {
    const uri = 'https://example.org/concept/pepper';
    const resource = { type: 'Concept', prefLabel: 'Pepper' } as LinkedArtNode;
    const markup = renderToStaticMarkup(createElement(EntityPreviewCard, {
      data: getResourcePreview(resource, uri),
    }));

    expect(markup.match(/target="_blank"/g)).toHaveLength(2);
    expect(markup.match(/rel="noopener noreferrer"/g)).toHaveLength(2);
    expect(markup).toContain('external-link-icon');
  });

  it('renders canonical relations as internal and unrelated URIs as external', async () => {
    const { RelationLink } = await vi.importActual<typeof import('./RelationLink.tsx')>('./RelationLink.tsx');
    const client = new QueryClient();
    const internal = `${canonicalBase}/thesaurus:ner`;
    const external = 'https://example.org/concept/pepper';
    for (const uri of [internal, external]) {
      client.setQueryData(['entity-resource', uri], { type: 'Concept', prefLabel: 'Resolved name' });
    }
    const markup = renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client },
      createElement('div', null,
        createElement(RelationLink, { node: { id: internal, type: 'Concept' } }),
        createElement(RelationLink, { node: { id: external, type: 'Concept' } }),
      ),
    ));

    expect(markup).toContain(`href="/${handle}/thesaurus:ner"`);
    expect(markup).toContain(`href="${external}"`);
    expect(markup.match(/target="_blank"/g)).toHaveLength(1);
    expect(markup).toContain('external-link-icon');
  });

  it('fetches canonical GLOBALISE relation details as JSON-LD', async () => {
    const uri = `${canonicalBase}/thesaurus:ner`;
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ id: uri, type: 'Concept' }),
    });
    vi.stubGlobal('fetch', fetch);

    await expect(fetchEntityResource(uri)).resolves.toMatchObject({ id: uri });
    expect(fetch).toHaveBeenCalledWith(`${uri}.json`, expect.any(Object));
  });

  it('does not fetch external relation URIs', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);

    await expect(fetchEntityResource('http://vocab.getty.edu/aat/300026685')).resolves.toBeUndefined();
    await expect(fetchEntityResource('https://example.org/thing')).resolves.toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('occurrence card', () => {
  it('groups records and sources without an identifier or references panel', () => {
    const entity: LinkedArtNode = {
      type: 'Event',
      involved: [{ type: 'HumanMadeObject', id: 'https://example.org/object' }],
      identified_by: [{ type: 'Identifier', content: 'CO_0001' }],
      is_appellative_subject_of: [{ type: 'AppellativeStatus' }],
      referred_to_by: [{ type: 'LinguisticObject', content: 'A source' }],
    };

    const html = renderToStaticMarkup(
      createElement(OccurrenceCardBody, { entity }),
    );

    expect(html).toContain('Occurrence details');
    expect(html).toContain('Involved');
    expect(html).toContain('Name record');
    expect(html).toContain('Further information');
    expect(html).toContain('Sources');
    expect(html).toContain('A source');
    expect(html).not.toContain('CO_0001');
    expect(html).not.toContain('Identifier');
    expect(html).not.toContain('data-side="right"');
  });

  it('does not show an empty details section for an identifier alone', () => {
    const entity: LinkedArtNode = {
      type: 'Event',
      identified_by: [{ type: 'Identifier', content: 'CO_0001' }],
    };

    const html = renderToStaticMarkup(
      createElement(OccurrenceCardBody, { entity }),
    );
    expect(html).not.toContain('Occurrence details');
  });

  it('shows distinct alternative names in the overview', () => {
    const name = {
      type: 'AppellativeStatus',
      ascribes_appellation: [{ type: 'Name', content: 'Other name' }],
    };
    const entity: LinkedArtNode = {
      type: 'Event',
      identified_by: [{ type: 'Name', content: 'Event title' }],
      is_appellative_subject_of: [name, name],
    };

    const html = renderToStaticMarkup(
      createElement(OccurrenceOverview, { entity }),
    );
    expect(html).toContain('also: Other name');
  });

  it('does not use an embedded label as a title', () => {
    const entity: LinkedArtNode = {
      type: 'Event',
      _label: 'Unresolved label',
    };
    expect(getOccurrenceTitle(entity)).toBe('Name not recorded');
  });

  it('keeps additional recorded dates alongside a nested timespan', () => {
    const entity: LinkedArtNode = {
      type: 'Event',
      timespan: {
        type: 'TimeSpan',
        begin_of_the_begin: '1764-10-20',
        end_of_the_end: '1764-10-20',
      },
      'crm:P4_has_time-span': ['1765-01-01', '1766-01-01'],
    };

    const html = renderToStaticMarkup(
      createElement(OccurrenceCardBody, { entity }),
    );
    expect(html).toContain('1764-10-20');
    expect(html).toContain('1765-01-01');
    expect(html).toContain('1766-01-01');
  });

  it('keeps ambiguous nested dates when a direct date supplies a timespan', () => {
    const entity: LinkedArtNode = {
      type: 'Event',
      timespan: {
        type: 'TimeSpan',
        begin_of_the_begin: ['1764-01-01', '1765-01-01'],
      },
      'crm:P4_has_time-span': ['1766-01-01'],
    };

    const html = renderToStaticMarkup(
      createElement(OccurrenceCardBody, { entity }),
    );
    expect(html).toContain('1764-01-01');
    expect(html).toContain('1765-01-01');
    expect(html).toContain('1766-01-01');
  });
});

describe('conversion card', () => {
  it('does not use an embedded label as a title', () => {
    expect(getConversionTitle({
      type: 'FinancialExchange',
      _label: 'untrusted',
    })).toBe('Name not recorded');
  });

  it('displays values, ranges and recorded original names without labels', () => {
    const entity: LinkedArtNode = {
      type: 'FinancialExchange',
      intentionally_initiated: [{
        type: 'ExchangeValue',
        has_exchange_value_subject: [{
          type: 'Dimension',
          value: '1.0',
          unit: { type: 'ExchangeUnit', id: 'https://example.org/unit' },
          identified_by: [{
            type: 'Name',
            content: 'Marck',
            classified_as: [{
              type: 'Type',
              id: 'http://vocab.getty.edu/aat/300417204',
              _label: 'untrusted',
            }],
          }],
        }],
        ascribes_exchange_value_equivalent: [{
          type: 'Dimension',
          lower_value_limit: '71',
          upper_value_limit: '71.25',
          unit: { type: 'ExchangeUnit', id: 'https://example.org/target' },
        }],
      }],
    };

    const html = renderToStaticMarkup(createElement(ConversionCardBody, {
      entity,
    }));
    expect(html).toContain('1.0');
    expect(html).toContain('71–71.25');
    expect(html).toContain('Marck');
    expect(html).toContain('https://example.org/unit');
    expect(html).not.toContain('untrusted');
    expect(html).toContain('References');
  });

  it('keeps all recorded exchange dimensions', () => {
    const entity: LinkedArtNode = {
      type: 'FinancialExchange',
      intentionally_initiated: [{
        type: 'ExchangeValue',
        has_exchange_value_subject: [
          { type: 'Dimension', value: '1' },
          { type: 'Dimension', value: '2' },
        ],
      }],
    };

    const html = renderToStaticMarkup(createElement(ConversionCardBody, {
      entity,
    }));
    expect(html).toContain('>1<');
    expect(html).toContain('>2<');
  });

  it('shows recorded exchange values and links in the overview', () => {
    const entity: LinkedArtNode = {
      type: 'FinancialExchange',
      intentionally_initiated: [{
        type: 'ExchangeValue',
        has_exchange_value_subject: [{
          type: 'Dimension',
          value: '1',
          unit: { type: 'ExchangeUnit', id: 'https://example.org/from' },
        }],
        ascribes_exchange_value_equivalent: [{
          type: 'Dimension',
          lower_value_limit: '2',
          upper_value_limit: '3',
          unit: { type: 'ExchangeUnit', id: 'https://example.org/to' },
        }],
      }],
    };
    const html = renderToStaticMarkup(createElement(ConversionOverview, {
      entity,
    }));
    expect(html).toContain('From');
    expect(html).toContain('To');
    expect(html).toContain('>1 ');
    expect(html).toContain('2–3');
    expect(html).toContain('href="https://example.org/from"');
    expect(html).toContain('href="https://example.org/to"');
  });

  it('omits the overview when no exchange values are recorded', () => {
    const html = renderToStaticMarkup(createElement(ConversionOverview, {
      entity: { type: 'FinancialExchange' },
    }));
    expect(html).toBe('');
  });

  it('keeps additional dates when a nested timespan is present', () => {
    const entity: LinkedArtNode = {
      type: 'FinancialExchange',
      timespan: {
        type: 'TimeSpan',
        begin_of_the_begin: '1691-01-01',
        end_of_the_end: '1691-12-31',
      },
      'crm:P4_has_time-span': ['1692-01-01', '1693-01-01'],
    };

    const html = renderToStaticMarkup(createElement(ConversionCardBody, {
      entity,
    }));
    expect(html).toContain('1692-01-01');
    expect(html).toContain('1693-01-01');
  });
});

describe('record card loading', () => {
  function deferred() {
    let resolve!: (value: unknown) => void;
    let reject!: (error: Error) => void;
    const promise = new Promise<unknown>((yes, no) => {
      resolve = yes;
      reject = no;
    });
    return { promise, resolve, reject };
  }
  const uri = (name: string) => `${canonicalBase}/person:${name}`;
  const entity = (name: string) => ({ id: uri(name), type: 'Person', _label: name });

  beforeEach(() => {
    vi.spyOn(common, 'fetchJson').mockReset();
    useObjectCardStore.setState({ cardState: { ...emptyCardState } });
  });

  it('hides the previous ready card while another record loads', async () => {
    vi.mocked(common.fetchJson).mockResolvedValueOnce(entity('A'));
    await loadObjectCard(uri('A'));
    const pending = deferred();
    vi.mocked(common.fetchJson).mockReturnValueOnce(pending.promise);
    const loading = loadObjectCard(uri('B'));
    expect(useObjectCardStore.getState().cardState).toMatchObject({
      uri: uri('B'), isLoading: true, isReady: false, type: null,
    });
    pending.resolve(entity('B'));
    await loading;
  });

  it('ignores a late response from an earlier request', async () => {
    const first = deferred();
    vi.mocked(common.fetchJson)
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(entity('B'));
    const old = loadObjectCard(uri('A'));
    await loadObjectCard(uri('B'));
    first.resolve(entity('A'));
    await old;
    expect(useObjectCardStore.getState().entityState.uri).toBe(uri('B'));
    expect(useObjectCardStore.getState().cardState.uri).toBe(uri('B'));
  });

  it('ignores a late failure from an earlier request', async () => {
    const first = deferred();
    vi.mocked(common.fetchJson)
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(entity('B'));
    const old = loadObjectCard(uri('A'));
    await loadObjectCard(uri('B'));
    first.reject(new Error('Old failure'));
    await old;
    expect(useObjectCardStore.getState().cardState).toMatchObject({
      uri: uri('B'), isReady: true, error: null,
    });
  });

  it('shows loading before the route’s loading effect runs', async () => {
    vi.mocked(common.fetchJson).mockResolvedValueOnce(entity('A'));
    await loadObjectCard(uri('A'));
    const markup = renderToStaticMarkup(
      createElement(ObjectCardView, { uri: uri('B') }),
    );
    expect(markup).toContain(loadingRecordLabel);
    expect(markup).not.toContain('Error:');
  });

  it('ignores a late concept response after an entity has loaded', async () => {
    const first = deferred();
    const conceptUri = 'https://id.globalise.nl/hdl:20.500.14722/thesaurus:old';
    const previousConcept = useObjectCardStore.getState().skosConceptState;
    vi.mocked(common.fetchJson)
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce(entity('B'));
    const old = loadObjectCard(conceptUri);
    await loadObjectCard(uri('B'));
    first.resolve({ id: conceptUri, type: 'skos:Concept', prefLabel: [] });
    await old;
    expect(useObjectCardStore.getState().skosConceptState).toBe(previousConcept);
    expect(useObjectCardStore.getState().cardState).toMatchObject({
      uri: uri('B'), type: 'entity',
    });
  });

  afterEach(() => vi.restoreAllMocks());
});
