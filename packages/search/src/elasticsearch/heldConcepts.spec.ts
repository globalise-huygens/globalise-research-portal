import { describe, expect, it, vi } from 'vitest';
import type { Client } from '@elastic/elasticsearch';
import { findHeldConcepts, toHeldConcepts, toHeldValues } from './heldConcepts';

const first = (id: string) => `https://id.globalise.nl/hdl:20.500.14722/thesaurus:${id}`;
const second = (id: string) => `https://data.globalise.huygens.knaw.nl/hdl:20.500.14722/thesaurus:${id}`;

describe(toHeldConcepts.name, () => {
  it('has the values of a field by their concept, under every address that the field has it', () => {
    const held = toHeldConcepts([first('soldier'), first('sailor'), second('soldier')]);

    expect(held.get('soldier')).toEqual([first('soldier'), second('soldier')]);
    expect(held.get('sailor')).toEqual([first('sailor')]);
  });
});

describe(toHeldValues.name, () => {
  it('gives the values that the field holds of the concepts, and nothing for a concept that it does not hold', () => {
    const held = toHeldConcepts([first('soldier'), first('sailor')]);

    expect(toHeldValues(held, new Set(['sailor', 'sergeant', 'soldier']))).toEqual([first('sailor'), first('soldier')]);
    expect(toHeldValues(held, [])).toEqual([]);
  });
});

describe(findHeldConcepts.name, () => {
  const elasticWith = (keys: string[]) => {
    const search = vi.fn(() => Promise.resolve({ aggregations: { values: { buckets: keys.map((key) => ({ key })) } } }));
    return { elastic: { search } as unknown as Client, search };
  };

  it('asks an index for every value of the field once, with the fields that are read from the records', async () => {
    const { elastic, search } = elasticWith([first('company')]);
    const runtimeMappings = { organizationClassification: { type: 'keyword' as const } };
    const index = { esIndex: 'organization-objects', runtimeMappings };

    const held = await findHeldConcepts(elastic, index, 'organizationClassification');
    await findHeldConcepts(elastic, index, 'organizationClassification');

    expect(held.get('company')).toEqual([first('company')]);
    expect(search).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledWith({
      index: 'organization-objects',
      size: 0,
      runtime_mappings: runtimeMappings,
      aggs: { values: { terms: { field: 'organizationClassification', size: 50000 } } },
    });
  });

  it('asks again after a request that failed', async () => {
    const search = vi.fn()
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce({ aggregations: { values: { buckets: [{ key: first('fluit') }] } } });
    const elastic = { search } as unknown as Client;

    await expect(findHeldConcepts(elastic, { esIndex: 'ship-objects' }, 'shipType')).rejects.toThrow('down');
    expect((await findHeldConcepts(elastic, { esIndex: 'ship-objects' }, 'shipType')).get('fluit')).toEqual([first('fluit')]);
  });
});
