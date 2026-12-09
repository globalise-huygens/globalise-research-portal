import { describe, expect, it, vi } from 'vitest';
import type { Client } from '@elastic/elasticsearch';
import { getQuery } from '@knaw-huc/searchfield';
import { fieldRegistry } from '../fields/fieldRegistry';
import { documentsIndex } from '../fields/tabs';
import resolveQuery from './resolveQuery.server';

type Request = { index: string; query?: object; aggs?: object };

// An Elasticsearch that answers each request with what `answer` gives for it: hits, the paths of
// concept ids of a field, or the values of a field
function elasticWith(answer: (request: Request) => { hits?: object[]; paths?: string[]; values?: string[] }) {
  const toBuckets = (keys: string[]) => ({ buckets: keys.map((key) => ({ key })) });
  const search = vi.fn((request: Request) => {
    const { hits = [], paths = [], values = [] } = answer(request);
    return Promise.resolve({ hits: { hits }, aggregations: { paths: toBuckets(paths), values: toBuckets(values) } });
  });
  return { elastic: { search } as unknown as Client, search };
}

const concept = (id: string, ...title: string[]) => ({ _id: `thesaurus:${id}`, _source: { title } });
const resolve = (elastic: Client, source: string) => resolveQuery(elastic, getQuery(source, { fields: fieldRegistry }).query!);

describe(resolveQuery.name, () => {
  it('finds the concepts with exactly this label before those with a longer label', async () => {
    const { elastic } = elasticWith(() => ({ hits: [concept('a', 'timmerman van het kasteel'), concept('b', 'Timmerman', 'carpenter')] }));

    const { concepts } = await resolve(elastic, 'doctype:timmerman');

    expect(concepts['doctype|text|timmerman'].ids).toEqual(['b']);
  });

  it('finds every concept with the text in a label when none has exactly this label', async () => {
    const { elastic } = elasticWith(() => ({ hits: [concept('a', 'smid van het kasteel'), concept('b', 'smid te Batavia')] }));

    expect((await resolve(elastic, 'doctype:smid')).concepts['doctype|text|smid'].ids).toEqual(['a', 'b']);
  });

  it('reads the narrower concepts from the paths of concept ids, for the concept ids in the text', async () => {
    const { elastic, search } = elasticWith(({ index }) => (index === 'thesaurus-objects'
      ? { hits: [concept('officer', 'officier')] }
      : { paths: ['military|officer', 'military|officer|captain', 'military|officer|captain|sea-captain', 'military|soldier'] }));

    const { concepts } = await resolve(elastic, 'profession:officier');

    expect(concepts['profession|text|officier']).toEqual({ ids: ['officer'], withNarrower: ['officer', 'captain', 'sea-captain'] });
    // From the documents, and from the persons: the index of 9 December has no ways to the occupations of a document
    expect(search.mock.calls[1][0]).toMatchObject({
      index: documentsIndex,
      aggs: { paths: { terms: { field: 'professionIdPaths.tree', include: '.*(officer).*' } } },
    });
    expect(search.mock.calls[2][0]).toMatchObject({
      index: 'person-objects',
      aggs: { paths: { terms: { field: 'personOccupation.tree', include: '.*(officer).*' } } },
    });
  });

  it('takes a picked concept by its id, without asking the thesaurus', async () => {
    const { elastic, search } = elasticWith(() => ({ paths: [] }));
    const picked = '@{Concept|https://id.globalise.nl/hdl:20.500.14722/thesaurus:picked-1|kapitein}';

    const { concepts } = await resolve(elastic, picked);

    expect(Object.values(concepts)).toEqual([{ ids: ['picked-1'], withNarrower: ['picked-1'] }]);
    expect(search.mock.calls.map(([request]) => request.index)).not.toContain('thesaurus-objects');
  });

  it('finds every spelling of a picked record by the id of its document', async () => {
    const { elastic, search } = elasticWith(() => ({ hits: [{ _id: 'ship:DAS_1', _source: { title: ['Mijdrecht', 'Meijdregt'] } }] }));

    const { names } = await resolve(elastic, '@{Ship|https://id.globalise.nl/hdl:20.500.14722/ship:DAS_1|Mijdrecht}');

    expect(Object.values(names)).toEqual([['Mijdrecht', 'Meijdregt']]);
    expect(search.mock.calls[0][0]).toMatchObject({ index: 'ship-objects', query: { ids: { values: ['ship:DAS_1'] } } });
  });

  it('finds the names of the polities with a name, also by a wildcard', async () => {
    const { elastic, search } = elasticWith(() => ({ hits: [{ _id: 'polity:1', _source: { title: ['Mataram', 'Mataram Sultanate'] } }] }));

    const { names } = await resolve(elastic, 'polity:Matar* polity:"Mataram Sultanate"');

    expect(names['polity|text|matar*']).toEqual(['Mataram', 'Mataram Sultanate']);
    expect(search.mock.calls.map(([request]) => request.query)).toEqual([
      { wildcard: { title: { value: 'matar*' } } },
      { match_phrase: { title: 'Mataram Sultanate' } },
    ]);
  });

  it('looks up how other records name a place, for the tabs whose records name places', async () => {
    const amsterdam = { _id: 'place:GLOB2_937', _source: { identifier: ['GLOB2_937', 'http://sws.geonames.org/2759794'] } };
    const { elastic, search } = elasticWith(() => ({ hits: [amsterdam] }));
    const query = (source: string) => getQuery(source, { fields: fieldRegistry }).query!;

    const picked = await resolveQuery(elastic, query('@{place|https://id.globalise.nl/hdl:20.500.14722/place:GLOB2_937|Amsterdam}'), 'persons');
    expect(Object.values(picked.records)).toEqual([[{ id: 'place:GLOB2_937', localId: 'GLOB2_937', identifiers: ['http://sws.geonames.org/2759794'] }]]);
    expect(search.mock.calls[0][0]).toMatchObject({ index: 'place-objects', query: { ids: { values: ['place:GLOB2_937'] } } });

    const typed = await resolveQuery(elastic, query('place:amsterdam'), 'ships');
    expect(typed.records['place|text|amsterdam']).toEqual([{ id: 'place:GLOB2_937', localId: 'GLOB2_937', identifiers: ['http://sws.geonames.org/2759794'] }]);
  });

  it('names a place that the gazetteer does not have by its address elsewhere, without asking the index', async () => {
    const { elastic, search } = elasticWith(() => ({ hits: [] }));
    const stockholm = 'http://sws.geonames.org/2673730/';

    const picked = await resolveQuery(elastic, getQuery(`@{place|${stockholm}|Stockholm}`, { fields: fieldRegistry }).query!, 'persons');

    expect(Object.values(picked.records)).toEqual([[{ id: stockholm, localId: stockholm, identifiers: [] }]]);
    expect(search).not.toHaveBeenCalled();
  });

  it('looks up how the places name a picked place, for the Places tab: a place is also the places within it', async () => {
    const amsterdam = { _id: 'place:GLOB2_937', _source: { identifier: ['GLOB2_937', 'http://sws.geonames.org/2759794'] } };
    const { elastic, search } = elasticWith(() => ({ hits: [amsterdam] }));
    const query = (source: string) => getQuery(source, { fields: fieldRegistry }).query!;

    const picked = await resolveQuery(elastic, query('@{place|https://id.globalise.nl/hdl:20.500.14722/place:GLOB2_937|Amsterdam}'), 'places');
    expect(Object.values(picked.records)).toEqual([[{ id: 'place:GLOB2_937', localId: 'GLOB2_937', identifiers: ['http://sws.geonames.org/2759794'] }]]);

    // A person on the Persons tab is that person alone
    search.mockClear();
    await resolveQuery(elastic, query('@{person|https://id.globalise.nl/hdl:20.500.14722/person:Person_1|Jan}'), 'persons');
    expect(search).not.toHaveBeenCalled();
  });

  it('finds the schemes of the thesaurus with the words of a text in their label, for the Concepts tab', async () => {
    const labels: Record<string, string> = { 'scheme-1': 'Occupations', 'scheme-2': 'Units of measure' };
    vi.stubGlobal('fetch', vi.fn((url: string) => Promise.resolve({
      ok: true, json: () => Promise.resolve({ prefLabel: [{ '@language': 'en', '@value': labels[url.slice(url.lastIndexOf(':') + 1)] }] }),
    })));
    const { elastic, search } = elasticWith(() => ({ values: ['thesaurus:scheme-1', 'thesaurus:scheme-2'] }));
    const query = (source: string) => getQuery(source, { fields: fieldRegistry }).query!;

    const typed = await resolveQuery(elastic, query('scheme:occupations scheme:"measure units" scheme:meas* scheme:cloth'), 'concepts');

    expect(typed.values).toEqual({
      'scheme|text|occupations': ['thesaurus:scheme-1'],
      'scheme|text|measure units': ['thesaurus:scheme-2'],
      'scheme|text|meas*': ['thesaurus:scheme-2'],
      'scheme|text|cloth': [],
    });
    expect(search.mock.calls[0][0]).toMatchObject({ index: 'thesaurus-objects', aggs: { values: { terms: { field: 'conceptScheme.tree' } } } });

    // A picked scheme is its id: nothing is looked up
    search.mockClear();
    expect((await resolveQuery(elastic, query('@{scheme|thesaurus:scheme-2|Units of measure}'), 'concepts')).values).toEqual({});
    expect(search).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it('names a picked record that is not in the index by its id, and has no record for a name that none has', async () => {
    const { elastic } = elasticWith(() => ({ hits: [] }));
    const query = (source: string) => getQuery(source, { fields: fieldRegistry }).query!;

    const picked = await resolveQuery(elastic, query('@{person|https://id.globalise.nl/hdl:20.500.14722/person:Person_404|Gone}'), 'ships');
    expect(Object.values(picked.records)).toEqual([[{ id: 'person:Person_404', localId: 'Person_404', identifiers: [] }]]);
    expect((await resolveQuery(elastic, query('place:nergensland'), 'ships')).records['place|text|nergensland']).toEqual([]);
  });

  it('searches a record that is not in the index by the name it was written with', async () => {
    const { elastic } = elasticWith(() => ({ hits: [] }));

    expect((await resolve(elastic, 'polity:Nergensland')).names['polity|text|nergensland']).toEqual(['Nergensland']);
  });

  it('looks nothing up for words, typed persons and places, and metadata', async () => {
    const { elastic, search } = elasticWith(() => ({}));

    await resolve(elastic, 'peper person:coen place:Batavia title:missive year:1680 (ship:* event:Payment)~5');

    expect(search).not.toHaveBeenCalled();
  });

  it('asks once for the same pill', async () => {
    const { elastic, search } = elasticWith(() => ({ hits: [concept('x', 'eenmalig')] }));

    await resolve(elastic, 'doctype:eenmalig');
    await resolve(elastic, 'doctype:Eenmalig doctype:eenmalig');

    expect(search).toHaveBeenCalledTimes(1);
  });

  it('asks again after a lookup that failed', async () => {
    const search = vi.fn()
      .mockRejectedValueOnce(new Error('timeout'))
      .mockResolvedValue({ hits: { hits: [concept('y', 'tweedekans')] } });
    const elastic = { search } as unknown as Client;

    await expect(resolve(elastic, 'doctype:tweedekans')).rejects.toThrow('timeout');

    expect((await resolve(elastic, 'doctype:tweedekans')).concepts['doctype|text|tweedekans'].ids).toEqual(['y']);
  });

  it('refuses a query with more pills to look up than anyone writes', async () => {
    const { elastic } = elasticWith(() => ({}));
    const pills = Array.from({ length: 51 }, (_, index) => `doctype:soort${index}`).join(' ');

    await expect(resolve(elastic, pills)).rejects.toThrow('at most 50 pills');
  });

  it('reads the narrower concepts from the ways of the persons too, which name a concept with `thesaurus:` before its id', async () => {
    const { elastic, search } = elasticWith(({ index }) => (index === 'thesaurus-objects'
      ? { hits: [concept('widow', 'weduwe')] }
      : { paths: ['thesaurus:status|thesaurus:widow', 'thesaurus:status|thesaurus:widow|thesaurus:rich-widow'] }));

    const { concepts } = await resolve(elastic, 'status:weduwe');

    expect(concepts['status|text|weduwe']).toEqual({ ids: ['widow'], withNarrower: ['widow', 'rich-widow'] });
    expect(search.mock.calls[1][0]).toMatchObject({ index: 'person-objects', aggs: { paths: { terms: { field: 'personStatus.tree' } } } });
  });

  it('looks up only the concepts themselves for a tab with records: the ways of a record have every concept above its own', async () => {
    const { elastic, search } = elasticWith(() => ({ hits: [concept('gunner', 'konstabel')] }));
    const query = getQuery('profession:konstabel', { fields: fieldRegistry }).query!;

    const forPersons = await resolveQuery(elastic, query, 'persons');
    const forConcepts = await resolveQuery(elastic, query, 'concepts');

    expect(forPersons.concepts['profession|text|konstabel']).toEqual({ ids: ['gunner'], withNarrower: ['gunner'] });
    expect(forConcepts.concepts['profession|text|konstabel']).toEqual({ ids: ['gunner'], withNarrower: ['gunner'] });
    expect(search.mock.calls.map(([request]) => request.index)).toEqual(['thesaurus-objects']);
  });

  it('looks up the names of a polity for the places, and nothing for a field that a tab searches in its own names', async () => {
    const { elastic, search } = elasticWith(() => ({ hits: [{ _id: 'polity:Polity_10', _source: { title: ['Ayutthaya', 'Siam'] } }] }));

    const forPlaces = await resolveQuery(elastic, getQuery('polity:Ayutthaya', { fields: fieldRegistry }).query!, 'places');
    expect(forPlaces.names['polity|text|ayutthaya']).toEqual(['Ayutthaya', 'Siam']);

    search.mockClear();
    const forPolities = await resolveQuery(elastic, getQuery('polity:Pegu', { fields: fieldRegistry }).query!, 'polities');
    expect(forPolities).toEqual({ concepts: {}, names: {}, records: {}, values: {} });
    expect(search).not.toHaveBeenCalled();
  });
});
