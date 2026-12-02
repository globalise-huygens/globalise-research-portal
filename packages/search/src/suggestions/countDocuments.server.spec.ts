import { describe, expect, it, vi } from 'vitest';
import type { Client } from '@elastic/elasticsearch';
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

  it('does not keep a count that failed', async () => {
    const failing = { msearch: vi.fn(() => Promise.reject(new Error('down'))) } as unknown as Client;
    await expect(countDocuments(failing, ['event:Production'])).rejects.toThrow('down');

    expect(await countDocuments(fakeElastic([4]).elastic, ['event:Production'])).toEqual([4]);
  });
});
