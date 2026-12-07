import { describe, expect, it, vi } from 'vitest';
import type { Client } from '@elastic/elasticsearch';
import findParents from './findParents';

type Request = { index: string[]; aggs: { ways: { terms: { field: string; include: string } } } };

// An Elasticsearch whose records have these ways in a field
function elasticWith(ways: string[]) {
  const search = vi.fn(({ aggs }: Request) => {
    const include = new RegExp(`^(?:${aggs.ways.terms.include})$`);
    return Promise.resolve({ aggregations: { ways: { buckets: ways.filter((way) => include.test(way)).map((key) => ({ key })) } } });
  });
  return { elastic: { search } as unknown as Client, search };
}

describe(findParents.name, () => {
  it('reads what a record is part of from the ways to it that other records hold: the level above it', async () => {
    const { elastic, search } = elasticWith(['place:maluku', 'place:maluku|place:hila', 'place:maluku|place:hila|place:fort', 'place:ambon|place:hila']);

    const parents = await findParents(elastic, 'place.tree', ['place:hila', 'place:maluku', 'place:nowhere']);

    expect(parents.get('place:hila')).toEqual(['place:maluku', 'place:ambon']);
    // At the top of its ways, and named by nothing
    expect(parents.has('place:maluku')).toBe(false);
    expect(parents.has('place:nowhere')).toBe(false);
    expect(search.mock.calls[0][0]).toMatchObject({ aggs: { ways: { terms: { field: 'place.tree' } } } });
    expect(search.mock.calls[0][0].index).toContain('person-objects');
  });

  it('asks nothing for no records, and in more requests for more ids than fit in one pattern', async () => {
    const { elastic, search } = elasticWith(['place:top|place:number-40']);

    expect(await findParents(elastic, 'place.tree', [])).toEqual(new Map());
    expect(search).not.toHaveBeenCalled();

    const parents = await findParents(elastic, 'place.tree', Array.from({ length: 80 }, (_, at) => `place:number-${at}`));
    expect(search.mock.calls.length).toBeGreaterThan(1);
    expect(parents.get('place:number-40')).toEqual(['place:top']);
  });

  it('has no parents when the lookup fails: a result is shown without that line', async () => {
    const elastic = { search: vi.fn(() => Promise.reject(new Error('no answer'))) } as unknown as Client;

    expect(await findParents(elastic, 'place.tree', ['place:hila'])).toEqual(new Map());
  });
});
