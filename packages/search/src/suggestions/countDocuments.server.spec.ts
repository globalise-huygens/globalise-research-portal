import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import type { Client } from '@elastic/elasticsearch';
import { maxRequestBytes, RequestTooLargeError, toRequestBytes } from '../elasticsearch/requestSize.server';
import countDocuments from './countDocuments.server';

// An Elasticsearch that finds as many documents for the n-th query of a request as given
function fakeElastic(totals: number[]) {
  const msearch = vi.fn(({ searches }: { searches: unknown[] }) => Promise.resolve({
    responses: Array.from({ length: searches.length / 2 }, (_, position) => ({ hits: { total: { value: totals[position] } } })),
  }));
  return { elastic: { msearch } as unknown as Client, msearch };
}

describe(countDocuments.name, () => {
  it('counts every query in one request', async () => {
    const { elastic, msearch } = fakeElastic([7, 3]);

    expect(await countDocuments(elastic, ['event:Payment', 'event:Purchase'])).toEqual([7, 3]);
    expect(msearch).toHaveBeenCalledTimes(1);
    expect(msearch.mock.calls[0][0].searches).toHaveLength(4);
  });

  it('keeps what it counted, and asks only for the rest', async () => {
    const first = fakeElastic([5]);
    await countDocuments(first.elastic, ['event:Voyage']);
    const second = fakeElastic([9]);

    expect(await countDocuments(second.elastic, ['event:Voyage', 'event:Attack', 'event:Voyage'])).toEqual([5, 9, 5]);
    expect(second.msearch.mock.calls[0][0].searches).toHaveLength(2);
  });

  it('counts a query that can’t be compiled as 0, without asking', async () => {
    const { elastic, msearch } = fakeElastic([]);

    expect(await countDocuments(elastic, ['', '   '])).toEqual([0, 0]);
    expect(msearch).not.toHaveBeenCalled();
  });

  it('fails, and keeps nothing, when Elasticsearch could not run one of the searches', async () => {
    const failing = { msearch: vi.fn(() => Promise.resolve({ responses: [{ hits: { total: { value: 7 } } }, { error: { reason: 'too many requests' }, status: 429 }] })) } as unknown as Client;
    await expect(countDocuments(failing, ['event:Destruction', 'event:Move'])).rejects.toThrow('too many requests');

    // Not kept as 0: the next time it is counted
    expect(await countDocuments(fakeElastic([8, 2]).elastic, ['event:Destruction', 'event:Move'])).toEqual([8, 2]);
  });

  it('counts a query that is too large for the search server as 0, and the others as they are', async () => {
    // The connection of the client does not send such a request (requestSize.server.ts)
    const msearch = vi.fn(async ({ searches }: { searches: unknown[] }) => {
      if (await toRequestBytes(searches) > maxRequestBytes) {
        throw new RequestTooLargeError();
      }
      return { responses: Array.from({ length: searches.length / 2 }, () => ({ hits: { total: { value: 6 } } })) };
    });
    // A group of occupations with hundreds of occupations below it, each of which is searched in the text
    const broad = '@{profession|thesaurus%3Abroad-group|occupations}';
    const known = { concepts: { 'profession|record|thesaurus:broad-group': { ids: ['broad-group'], withNarrower: Array.from({ length: 700 }, randomUUID) } }, names: {}, records: {}, values: {} };

    expect(await countDocuments({ msearch } as unknown as Client, [broad, 'event:Sale'], known)).toEqual([0, 6]);
  });

  it('uses what the caller knows of the pills, without looking it up', async () => {
    const search = vi.fn();
    const { msearch } = fakeElastic([3]);
    const pill = '@{person|person%3APerson_1|Jan%20Coen}';

    const [count] = await countDocuments({ msearch, search } as unknown as Client, [pill], { concepts: {}, names: { 'person|record|person:Person_1': ['Jan Coen', 'Jan Koen'] }, records: {}, values: {} });

    expect(count).toBe(3);
    expect(search).not.toHaveBeenCalled();
    expect(JSON.stringify(msearch.mock.calls[0][0])).toContain('Jan Koen');
  });

  it('does not keep a count that failed', async () => {
    const failing = { msearch: vi.fn(() => Promise.reject(new Error('down'))) } as unknown as Client;
    await expect(countDocuments(failing, ['event:Production'])).rejects.toThrow('down');

    expect(await countDocuments(fakeElastic([4]).elastic, ['event:Production'])).toEqual([4]);
  });
});
