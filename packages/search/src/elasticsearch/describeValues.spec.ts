import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Client } from '@elastic/elasticsearch';
import { findFacet, type TermsFacet } from '../fields/facets';
import type { Tab } from '../fields/tabs';
import describeValues, { describeConcepts, describeRecords, locateValues } from './describeValues';

const uri = (id: string) => `https://id.globalise.nl/hdl:20.500.14722/${id}`;
const facetOf = (tab: Tab, key: string) => findFacet(tab, key) as TermsFacet;

function elasticWith(hits: object[]) {
  const search = vi.fn(() => Promise.resolve({ hits: { hits } }));
  return { elastic: { search } as unknown as Client, search };
}

describe(describeValues.name, () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows a name as it is, and adds it to the search as the field of the facet', async () => {
    const { elastic, search } = elasticWith([]);

    const describe = await describeValues(elastic, facetOf('persons', 'polity'), ['Laos', 'Lan Xang']);

    expect(describe('Laos')).toEqual({ label: 'Laos', pill: 'polity:Laos' });
    expect(describe('Lan Xang')).toEqual({ label: 'Lan Xang', pill: 'polity:"Lan Xang"' });
    expect(describe('')).toBeUndefined();
    expect(search).not.toHaveBeenCalled();
  });

  it('shows the code of a language by its English name, and adds it to the search by that name', async () => {
    const { elastic, search } = elasticWith([]);

    const describe = await describeValues(elastic, facetOf('documents', 'language'), ['nld', 'lzh', 'jav']);

    expect(describe('nld')).toEqual({ label: 'Dutch', pill: 'language:Dutch', names: ['nld'] });
    expect(describe('lzh')).toEqual({ label: 'Literary Chinese', pill: 'language:"Literary Chinese"', names: ['lzh'] });
    // A language that is not read by its name is added by its code
    expect(describe('jav')).toEqual({ label: 'Javanese', pill: 'language:jav', names: ['jav'] });
    expect(search).not.toHaveBeenCalled();
  });

  it('shows the id of a record by the label of its record, and adds it as a pill of that record', async () => {
    const jakarta = { _id: 'place:GLOB_90', _source: { id: uri('place:GLOB_90'), label: 'Jakarta', title: ['Batavia', 'Jakarta'], type: 'Place' } };
    const { elastic } = elasticWith([jakarta]);

    const describe = await describeValues(elastic, facetOf('places', 'place'), [uri('place:GLOB_90'), uri('place:gone-1')]);

    expect(describe(uri('place:GLOB_90'))).toEqual({
      label: 'Jakarta',
      pill: undefined,
      // By which the search field above the facets finds it too
      names: ['Batavia'],
    });
    // Its record is in no index: there is nothing to show but an id
    expect(describe(uri('place:gone-1'))).toBeUndefined();
  });

  it('shows a level of a tree, the id of a record in its index, by the label of its record, as a pill of the facet', async () => {
    const jakarta = { _id: 'place:GLOB_190', _source: { id: uri('place:GLOB_190'), label: 'Jakarta', title: ['Batavia', 'Jakarta'], type: 'Place' } };

    const describe = await describeRecords(elasticWith([jakarta]).elastic, 'place', ['place:GLOB_190']);

    expect(describe('place:GLOB_190')).toEqual({
      label: 'Jakarta',
      pill: `@{place|${encodeURIComponent(uri('place:GLOB_190'))}|Jakarta}`,
      names: ['Batavia'],
    });
  });

  it('shows a place that the gazetteer does not have by its name at GeoNames, with a pill of its address there', async () => {
    const stockholm = 'http://sws.geonames.org/2673730/';
    const describe = await describeRecords(elasticWith([]).elastic, 'place', [stockholm, 'http://sws.geonames.org/1/']);

    expect(describe(stockholm)).toEqual({ label: 'Stockholm', pill: `@{place|${encodeURIComponent(stockholm)}|Stockholm}` });
    expect(describe('http://sws.geonames.org/1/')).toBeUndefined();
    // A facet whose values can't be added to the search has no pill for it either
    expect((await describeRecords(elasticWith([]).elastic, undefined, [stockholm]))(stockholm)).toEqual({ label: 'Stockholm' });
  });

  it('adds an owner as a person or as an organisation, whichever its record is', async () => {
    const voc = { _id: 'group:ORG_91', _source: { id: uri('group:ORG_91'), label: 'The Company', type: 'Group', identifier: ['ORG_91'] } };
    const owner = { _id: 'person:Person_91', _source: { id: uri('person:Person_91'), label: 'Person Identified by Person_91', title: ['Todalima'], type: 'Person', identifier: ['Person_91'] } };
    const { elastic } = elasticWith([voc, owner]);

    const describe = await describeValues(elastic, facetOf('ships', 'owner'), [uri('group:ORG_91'), uri('actor:Person_91')]);

    expect(describe(uri('group:ORG_91'))?.pill).toMatch(/^@\{organisation\|.*group%3AORG_91\|The%20Company\}$/);
    expect(describe(uri('actor:Person_91'))).toMatchObject({
      label: 'Todalima',
      pill: `@{person|${encodeURIComponent(uri('person:Person_91'))}|Todalima}`,
    });
  });

  it('has no pill for a facet whose values are nothing to search for', async () => {
    const island = { _id: 'place:GLOB_91', _source: { id: uri('place:GLOB_91'), label: 'Ambon', type: 'Place' } };

    const describe = await describeRecords(elasticWith([island]).elastic, undefined, ['place:GLOB_91']);

    expect(describe('place:GLOB_91')).toEqual({ label: 'Ambon', pill: undefined, names: undefined });
  });

  it('asks once for the record of a value, also when it has none', async () => {
    const { elastic, search } = elasticWith([]);

    await describeValues(elastic, facetOf('ships', 'owner'), [uri('place:GLOB_92')]);
    await describeValues(elastic, facetOf('ships', 'owner'), [uri('place:GLOB_92')]);

    expect(search).toHaveBeenCalledTimes(1);
  });

  it('asks for every place at GeoNames when it can’t be read which have a record', async () => {
    // An index that answers the question which addresses have a record without a list. This goes
    // before the test below: once the list is read, the module keeps it
    const { elastic, search } = elasticWith([]);

    const describe = await describeRecords(elastic, 'place', ['http://sws.geonames.org/2988507/']);

    expect(describe('http://sws.geonames.org/2988507/')?.label).toBe('Paris');
    expect(JSON.stringify(search.mock.calls.at(-1))).toContain('2988507');
  });

  it('does not ask for the record of a place at GeoNames that no record names: the persons have thousands of them', async () => {
    const amsterdam = { _id: 'place:GLOB_94', _source: { id: uri('place:GLOB_94'), label: 'Amsterdam', type: 'Place', identifier: ['http://sws.geonames.org/2759794'] } };
    // The addresses at GeoNames that a record has, which is asked first, and then the records
    const search = vi.fn((request: { aggs?: object }) => Promise.resolve(request.aggs
      ? { _shards: { failed: 0 }, aggregations: { addresses: { sum_other_doc_count: 0, buckets: [{ key: 'http://sws.geonames.org/2759794' }] } } }
      : { hits: { hits: [amsterdam] } }));
    const birthplaces = ['http://sws.geonames.org/2673730/', 'http://sws.geonames.org/3099434/', 'http://sws.geonames.org/2759794/'];

    const describe = await describeRecords({ search } as unknown as Client, 'place', birthplaces);

    expect(describe('http://sws.geonames.org/2759794/')?.label).toBe('Amsterdam');
    expect(describe('http://sws.geonames.org/2673730/')?.label).toBe('Stockholm');
    expect(describe('http://sws.geonames.org/3099434/')?.label).toBe('Gdańsk');
    expect(search).toHaveBeenCalledTimes(2);
    const asked = JSON.stringify(search.mock.calls[1][0]);
    expect(asked).toContain('2759794');
    expect(asked).not.toContain('2673730');
    expect(asked).not.toContain('3099434');
  });

  it('does not keep that a value of a request has no record: a request can come with any text', async () => {
    const { elastic, search } = elasticWith([]);

    await describeValues(elastic, facetOf('ships', 'owner'), [], ['anything-93']);
    const describe = await describeValues(elastic, facetOf('ships', 'owner'), [], ['anything-93']);

    expect(describe('anything-93')).toBeUndefined();
    expect(search).toHaveBeenCalledTimes(2);
  });

  it('asks the thesaurus for the schemes of the index, and of a request only for what is an address of the thesaurus', async () => {
    const fetch = vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({ prefLabel: [{ '@language': 'en', '@value': 'Place types' }] }) }));
    vi.stubGlobal('fetch', fetch);
    const asked = uri('thesaurus:00000000-0000-4000-8000-000000000094');

    const describe = await describeValues(elasticWith([]).elastic, facetOf('concepts', 'collection'), [], [asked, 'anything-94', 'https://example.org/x']);

    // Its pill has its id as the index has it
    expect(describe(asked)).toEqual({ label: 'Place types', pill: `@{collection|${encodeURIComponent(asked)}|Place%20types}` });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('fails when no scheme can be read: the thesaurus is not there, which is not a facet without values', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: false, status: 503 })));

    await expect(describeValues(elasticWith([]).elastic, facetOf('concepts', 'collection'), [uri('thesaurus:scheme-95')])).rejects.toThrow();
  });

  it('shows a concept scheme by the English label of its record in the thesaurus, or none when it can’t be read', async () => {
    const fetch = vi.fn((url: string) => Promise.resolve(url.endsWith('scheme-1')
      ? { ok: true, json: () => Promise.resolve({ prefLabel: [{ '@language': 'nl', '@value': 'Goederen' }, { '@language': 'en', '@value': 'Commodities' }] }) }
      : { ok: false, status: 404 }));
    vi.stubGlobal('fetch', fetch);

    const describe = await describeValues(elasticWith([]).elastic, facetOf('concepts', 'collection'), [uri('thesaurus:scheme-1'), uri('thesaurus:scheme-2')]);

    expect(describe(uri('thesaurus:scheme-1'))).toMatchObject({ label: 'Commodities' });
    expect(describe(uri('thesaurus:scheme-2'))).toBeUndefined();
    expect(fetch.mock.calls[0][0]).toMatch(/\/thesaurus:scheme-1$/);
  });
});

describe(describeConcepts.name, () => {
  it('shows the concept at the end of a way by the label of its record, for an index that names concepts by their id alone', async () => {
    const letter = { _id: 'thesaurus:letter-1', _source: { id: uri('thesaurus:letter-1'), label: 'letter', title: ['brief', 'letter'], type: 'Concept' } };
    const { elastic, search } = elasticWith([letter]);

    const concepts = await describeConcepts(elastic, ['document-1|letter-1', 'document-1|gone-1']);

    expect(concepts.get('document-1|letter-1')).toMatchObject({ label: 'letter', names: ['brief'] });
    // Its record is not in the thesaurus: it keeps what the tree has for it
    expect(concepts.has('document-1|gone-1')).toBe(false);
    expect(JSON.stringify(search.mock.calls)).toContain('thesaurus:letter-1');
  });

  it('describes the ways that a request came with too: the selected values', async () => {
    const missive = { _id: 'thesaurus:missive-1', _source: { id: uri('thesaurus:missive-1'), label: 'missive', type: 'Concept' } };

    const concepts = await describeConcepts(elasticWith([missive]).elastic, [], ['document-1|missive-1']);

    expect(concepts.get('document-1|missive-1')?.label).toBe('missive');
  });
});

describe(locateValues.name, () => {
  it('gives the place of a value on the globe: of its record, or of GeoNames for a place without one', async () => {
    const ambon = { _id: 'place:GLOB_96', _source: { id: uri('place:GLOB_96'), label: 'Ambon', type: 'Place', geoPoint: { lat: -3.7, lon: 128.2 } } };
    const nowhere = { _id: 'place:GLOB_97', _source: { id: uri('place:GLOB_97'), label: 'Nowhere', type: 'Place' } };
    const { elastic } = elasticWith([ambon, nowhere]);

    const located = await locateValues(elastic, [uri('place:GLOB_96'), uri('place:GLOB_97'), 'http://sws.geonames.org/2673730/', 'http://sws.geonames.org/1/']);

    expect(located.get(uri('place:GLOB_96'))).toEqual({ label: 'Ambon', point: [128.2, -3.7], uri: uri('place:GLOB_96') });
    expect(located.get('http://sws.geonames.org/2673730/')).toEqual({ label: 'Stockholm', point: [18.06871, 59.32938] });
    // A record without coordinates, and a place that nothing knows, are not on the globe
    expect([...located.keys()]).toHaveLength(2);
  });
});
