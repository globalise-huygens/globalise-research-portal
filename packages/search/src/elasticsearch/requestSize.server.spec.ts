import { randomUUID } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import type { Client } from '@elastic/elasticsearch';
import {
  type JoinedSearch, maxRequestBytes, RequestTooLargeError, searchTogether, toRequestBatches, toRequestBytes,
} from './requestSize.server';

// The sizes of requests, each of which the search server has to take
const expectToFit = async (requests: readonly unknown[]) =>
  expect(Math.max(...await Promise.all(requests.map(toRequestBytes)))).toBeLessThanOrEqual(maxRequestBytes);

describe(toRequestBytes.name, () => {
  it('is the size of a request as the client zips it', async () => {
    const request = { query: { ids: { values: Array.from({ length: 200 }, randomUUID) } } };

    // The client zips with Node; the two differ by a few bytes of the header at most
    expect(Math.abs(await toRequestBytes(request) - gzipSync(JSON.stringify(request)).length)).toBeLessThan(20);
    expect(await toRequestBytes(request)).toBeLessThan(JSON.stringify(request).length);
  });
});

describe(toRequestBatches.name, () => {
  const toRequest = (ids: readonly string[]) => ({ size: ids.length, query: { ids: { values: ids } } });
  // Ids like those of the concepts: random, so that they stay large when zipped
  const ids = Array.from({ length: 3000 }, () => `thesaurus:${randomUUID()}`);

  it('is one part when the request of all items is small enough', async () => {
    expect(await toRequestBatches(ids.slice(0, 100), toRequest)).toEqual([ids.slice(0, 100)]);
  });

  it('divides the items over requests that the search server takes, in their order', async () => {
    const batches = await toRequestBatches(ids, toRequest);

    expect(await toRequestBytes(toRequest(ids))).toBeGreaterThan(maxRequestBytes);
    expect(batches.length).toBeGreaterThan(1);
    expect(batches.flat()).toEqual(ids);
    await expectToFit(batches.map(toRequest));
  });

  it('needs no more requests than twice what their size asks for', async () => {
    const batches = await toRequestBatches(ids, toRequest);

    expect(batches.length).toBeLessThanOrEqual(2 * Math.ceil(await toRequestBytes(toRequest(ids)) / maxRequestBytes));
  });

  it('divides a part again when its items are larger than the others', async () => {
    const long = Array.from({ length: 200 }, () => Array.from({ length: 20 }, randomUUID).join('|'));
    const mixed = [...long, ...ids.slice(0, 1000)];

    const batches = await toRequestBatches(mixed, toRequest);

    expect(batches.flat()).toEqual(mixed);
    await expectToFit(batches.map(toRequest));
  });

  it('leaves one item as it is, whatever the size of its request', async () => {
    const large = Array.from({ length: 1000 }, randomUUID).join('|');

    expect(await toRequestBatches([large], toRequest)).toEqual([[large]]);
  });

  it('has no parts without items', async () => {
    expect(await toRequestBatches([], toRequest)).toEqual([]);
  });
});

// A count of the documents with one of these concepts in their text: as large as its concepts are many
const toCount = (concepts: number): JoinedSearch => [
  { index: 'documents' },
  { size: 0, query: { terms: { annotatedText: Array.from({ length: concepts }, () => `personId:${randomUUID()}`) } } },
];

describe(searchTogether.name, () => {
  // An index that answers the n-th search that it gets, over all requests, with `n`
  function fakeElastic() {
    let position = 0;
    const msearch = vi.fn(({ searches }: { searches: unknown[] }) =>
      Promise.resolve({ responses: Array.from({ length: searches.length / 2 }, () => ({ answer: position++ })) }));
    return { elastic: { msearch } as unknown as Client, msearch };
  }

  it('sends searches that fit together in one request', async () => {
    const { elastic, msearch } = fakeElastic();

    expect(await searchTogether(elastic, [toCount(1), toCount(2), toCount(3)])).toEqual([{ answer: 0 }, { answer: 1 }, { answer: 2 }]);
    expect(msearch).toHaveBeenCalledTimes(1);
  });

  it('sends more searches than fit in one request in more, and gives the answers in the order of the searches', async () => {
    const { elastic, msearch } = fakeElastic();
    const searches = Array.from({ length: 8 }, () => toCount(150));

    const answers = await searchTogether(elastic, searches);

    expect(msearch.mock.calls.length).toBeGreaterThan(1);
    await expectToFit(msearch.mock.calls.map(([request]) => request.searches));
    expect(answers).toHaveLength(8);
    // Each request is answered when it is sent, so the answers of all are those of the searches in their order
    expect(msearch.mock.calls.flatMap(([request]) => request.searches)).toEqual(searches.flat());
  });

  it('has no answer for a search that is too large by itself, and the answers of the others', async () => {
    const msearch = vi.fn(async ({ searches }: { searches: unknown[] }) => {
      if (await toRequestBytes(searches) > maxRequestBytes) {
        throw new RequestTooLargeError();
      }
      return { responses: Array.from({ length: searches.length / 2 }, () => ({ answer: 'counted' })) };
    });

    const answers = await searchTogether({ msearch } as unknown as Client, [toCount(5), toCount(800), toCount(5)]);

    expect(answers).toEqual([{ answer: 'counted' }, null, { answer: 'counted' }]);
  });

  it('fails when a request fails in another way', async () => {
    const msearch = vi.fn(() => Promise.reject(new Error('down')));

    await expect(searchTogether({ msearch } as unknown as Client, [toCount(1)])).rejects.toThrow('down');
  });

  it('asks nothing without searches', async () => {
    const { elastic, msearch } = fakeElastic();

    expect(await searchTogether(elastic, [])).toEqual([]);
    expect(msearch).not.toHaveBeenCalled();
  });
});
