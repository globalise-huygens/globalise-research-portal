import { describe, expect, it, vi } from 'vitest';
import type { Client } from '@elastic/elasticsearch';
import findLabels from './findLabels';

const uri = (id: string) => `https://id.globalise.nl/hdl:20.500.14722/${id}`;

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
      size: 2,
      query: { ids: { values: ['thesaurus:fort', 'place:GLOB2_894'] } },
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
