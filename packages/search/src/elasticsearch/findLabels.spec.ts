import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { Client } from '@elastic/elasticsearch';
import findLabels, { findRecords } from './findLabels';
import { maxRequestBytes, toRequestBytes } from './requestSize.server';

const uri = (id: string) => `https://id.globalise.nl/hdl:20.500.14722/${id}`;

// The search for the records of values: the first part of its query has their ids
type RecordSearch = { query: { bool: { should: [{ ids: { values: string[] } }] } } };

function elasticWith(hits: object[]) {
  const search = vi.fn(() => Promise.resolve({ hits: { hits } }));
  return { elastic: { search } as unknown as Client, search };
}

describe(findLabels.name, () => {
  it('finds the labels of concepts and places in one request, by the ids of their records', async () => {
    const { elastic, search } = elasticWith([
      { _id: 'thesaurus:fort', _source: { label: 'fortifications', title: ['fort', 'fortifications'] } },
      { _id: 'place:GLOB2_894', _source: { label: 'Jakarta', title: ['Batavia', 'Jakarta'] } },
    ]);

    const labels = await findLabels(elastic, [uri('thesaurus:fort'), uri('place:GLOB2_894'), uri('thesaurus:fort')]);

    expect([...labels]).toEqual([[uri('thesaurus:fort'), 'fortifications'], [uri('place:GLOB2_894'), 'Jakarta']]);
    expect(search).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledWith(expect.objectContaining({
      index: expect.arrayContaining(['thesaurus-objects', 'place-objects']) as string[],
      query: {
        bool: expect.objectContaining({
          should: expect.arrayContaining([{ ids: { values: ['thesaurus:fort', 'place:GLOB2_894'] } }]) as object[],
        }) as object,
      },
    }));
  });

  it('finds the label of a record under each of its addresses', async () => {
    const { elastic } = elasticWith([{ _id: 'thesaurus:fort', _source: { label: 'fortifications' } }]);
    const older = 'https://data.globalise.huygens.knaw.nl/hdl:20.500.14722/thesaurus:fort';

    const labels = await findLabels(elastic, [older, uri('thesaurus:fort')]);

    expect(labels.get(older)).toBe('fortifications');
    expect(labels.get(uri('thesaurus:fort'))).toBe('fortifications');
  });

  it('gives a person, whose label is a placeholder, the first name', async () => {
    const { elastic } = elasticWith([{ _id: 'person:Person_1', _source: { label: 'Person Identified by Person_1', title: ['Arung Palakka'] } }]);

    expect((await findLabels(elastic, [uri('person:Person_1')])).get(uri('person:Person_1'))).toBe('Arung Palakka');
  });

  it('has no label for a record that is not in an index', async () => {
    const { elastic } = elasticWith([]);

    expect((await findLabels(elastic, [uri('place:gone')])).size).toBe(0);
  });

  it('has no labels when the lookup fails, so that the results are still shown', async () => {
    const elastic = { search: vi.fn(() => Promise.reject(new Error('index_not_found_exception'))) } as unknown as Client;

    expect((await findLabels(elastic, [uri('place:GLOB2_894')])).size).toBe(0);
  });

  it('asks nothing without ids', async () => {
    const { elastic, search } = elasticWith([]);

    expect((await findLabels(elastic, [])).size).toBe(0);
    expect(search).not.toHaveBeenCalled();
  });
});

describe(findRecords.name, () => {
  const amsterdam = { _id: 'place:GLOB2_937', _source: { id: uri('place:GLOB2_937'), label: 'Amsterdam', type: 'Place', identifier: ['GLOB2_937', 'http://sws.geonames.org/2759794'] } };
  const todalima = { _id: 'person:Person_7', _source: { id: uri('person:Person_7'), label: 'Person Identified by Person_7', title: ['Todalima'], type: 'Person', identifier: ['Person_7'] } };

  it('finds a record by an address elsewhere that it has as an identifier, with or without a slash at the end', async () => {
    const { elastic } = elasticWith([amsterdam]);

    const records = await findRecords(elastic, ['http://sws.geonames.org/2759794/', 'http://sws.geonames.org/2759794']);

    expect(records.get('http://sws.geonames.org/2759794/')).toEqual({ id: uri('place:GLOB2_937'), label: 'Amsterdam', type: 'Place' });
    expect(records.get('http://sws.geonames.org/2759794')?.label).toBe('Amsterdam');
  });

  it('finds a person by an address with another word before its identifier, and by its placeholder label', async () => {
    const { elastic, search } = elasticWith([todalima]);

    const records = await findRecords(elastic, [uri('actor:Person_7'), 'Person Identified by Person_7']);

    expect(records.get(uri('actor:Person_7'))).toEqual({ id: uri('person:Person_7'), label: 'Todalima', type: 'Person' });
    expect(records.get('Person Identified by Person_7')?.label).toBe('Todalima');
    expect(search).toHaveBeenCalledWith(expect.objectContaining({
      query: { bool: expect.objectContaining({ should: expect.arrayContaining([{ terms: { identifier: expect.arrayContaining(['Person_7']) as string[] } }]) as object[] }) as object },
    }));
  });

  it('finds the person itself, not a polity that lists the identifier of the person as its ruler', async () => {
    const bone = { _id: 'polity:Polity_43', _source: { id: uri('polity:Polity_43'), label: 'Bone', type: 'Polity', identifier: ['Polity_43', 'Person_7'] } };

    for (const hits of [[todalima, bone], [bone, todalima]]) {
      const records = await findRecords(elasticWith(hits).elastic, ['Person Identified by Person_7']);
      expect(records.get('Person Identified by Person_7')?.label).toBe('Todalima');
    }
  });

  it('finds the place itself for an address that the forts and offices in it have too, whatever comes first', async () => {
    const address = 'http://sws.geonames.org/1622786';
    const makassar = { _id: 'place:GLOB_189', _source: { id: uri('place:GLOB_189'), label: 'Makassar', type: 'Place', identifier: ['GLOB_189', address] } };
    const office = { _id: 'place:GLOB_189_HUM_1', _source: { id: uri('place:GLOB_189_HUM_1'), label: 'Maccassar (VOC area)', type: 'Place', identifier: ['GLOB_189_HUM_1', address] } };

    for (const hits of [[makassar, office], [office, makassar]]) {
      const records = await findRecords(elasticWith(hits).elastic, [`${address}/`]);
      expect(records.get(`${address}/`)?.label).toBe('Makassar');
    }
  });

  it('gives the other names of a record, by which it can be found too', async () => {
    const jakarta = { _id: 'place:GLOB2_894', _source: { id: uri('place:GLOB2_894'), label: 'Jakarta', title: ['Batavia', 'Jakarta'], type: 'Place' } };

    const records = await findRecords(elasticWith([jakarta]).elastic, [uri('place:GLOB2_894')]);

    expect(records.get(uri('place:GLOB2_894'))).toEqual({ id: uri('place:GLOB2_894'), label: 'Jakarta', type: 'Place', names: ['Batavia'] });
  });

  it('gives a place where it is, when its record says so', async () => {
    const jakarta = { _id: 'place:GLOB2_894', _source: { id: uri('place:GLOB2_894'), label: 'Jakarta', geoPoint: { lon: 106.8, lat: -6.1 } } };
    const nowhere = { _id: 'place:GLOB2_1', _source: { id: uri('place:GLOB2_1'), label: 'Nowhere' } };

    const records = await findRecords(elasticWith([jakarta, nowhere]).elastic, [uri('place:GLOB2_894'), uri('place:GLOB2_1')]);

    expect(records.get(uri('place:GLOB2_894'))?.point).toEqual([106.8, -6.1]);
    expect(records.get(uri('place:GLOB2_1'))).not.toHaveProperty('point');
  });

  it('asks for many values in parts, each a request that the search server takes', async () => {
    const search = vi.fn((_request: RecordSearch) => Promise.resolve({ hits: { hits: [] } }));
    // As many as the statuses of the persons, with ids like theirs
    const concepts = Array.from({ length: 1600 }, () => `thesaurus:${randomUUID()}`);

    await findRecords({ search } as unknown as Client, concepts);

    const requests = search.mock.calls.map(([request]) => request);
    expect(requests.length).toBeGreaterThan(1);
    expect(Math.max(...await Promise.all(requests.map(toRequestBytes)))).toBeLessThanOrEqual(maxRequestBytes);
    // Every value is asked for, once
    expect(requests.flatMap((request) => request.query.bool.should[0].ids.values)).toEqual(concepts);
  });

  it('finds the records of every part', async () => {
    const concepts = Array.from({ length: 1600 }, () => `thesaurus:${randomUUID()}`);
    // An index that has the record of every value that it is asked for
    const search = vi.fn((request: RecordSearch) => Promise.resolve({
      hits: { hits: request.query.bool.should[0].ids.values.map((id) => ({ _id: id, _source: { label: `label of ${id}` } })) },
    }));

    const records = await findRecords({ search } as unknown as Client, concepts);

    expect(search.mock.calls.length).toBeGreaterThan(1);
    expect(records.size).toBe(1600);
    expect(records.get(concepts[1599])?.label).toBe(`label of ${concepts[1599]}`);
  });

  it('has no record for a value that no index knows, and fails when the lookup fails', async () => {
    expect((await findRecords(elasticWith([amsterdam]).elastic, ['http://sws.geonames.org/1/'])).size).toBe(0);

    const failing = { search: vi.fn(() => Promise.reject(new Error('index_not_found_exception'))) } as unknown as Client;
    await expect(findRecords(failing, [uri('place:GLOB2_937')])).rejects.toThrow();
  });
});
