import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Client } from '@elastic/elasticsearch';

const amsterdam = 'http://sws.geonames.org/2759794/';
const stockholm = 'http://sws.geonames.org/2673730/';

function elasticWith(addresses: object) {
  const search = vi.fn(() => Promise.resolve({ _shards: { failed: 0 }, aggregations: { addresses } }));
  return { elastic: { search } as unknown as Client, search };
}

// The addresses as the records have them: mostly without the slash at the end that the persons write
const ofRecords = { sum_other_doc_count: 0, buckets: [{ key: 'http://sws.geonames.org/2759794' }, { key: 'http://sws.geonames.org/1642911/' }] };

describe('getPlacesWithoutRecord', () => {
  // What it read is kept by the module: each test starts without
  let getPlacesWithoutRecord: typeof import('./geonamesRecords.server').getPlacesWithoutRecord;
  beforeEach(async () => {
    vi.resetModules();
    ({ getPlacesWithoutRecord } = await import('./geonamesRecords.server'));
  });
  afterEach(() => vi.useRealTimers());

  it('says that a place at GeoNames has no record when no record has its address as an identifier', async () => {
    const hasNoRecord = await getPlacesWithoutRecord(elasticWith(ofRecords).elastic);

    expect(hasNoRecord(stockholm)).toBe(true);
    expect(hasNoRecord(amsterdam)).toBe(false);
    expect(hasNoRecord('http://sws.geonames.org/1642911')).toBe(false);
  });

  it('says it of nothing else: any other value can have a record', async () => {
    const hasNoRecord = await getPlacesWithoutRecord(elasticWith(ofRecords).elastic);

    expect(hasNoRecord('place:GLOB_190')).toBe(false);
    expect(hasNoRecord('https://id.globalise.nl/hdl:20.500.14722/thesaurus:fort')).toBe(false);
    expect(hasNoRecord('Stockholm')).toBe(false);
  });

  it('asks the indexes of the records once an hour, in a request without values', async () => {
    vi.useFakeTimers();
    const { elastic, search } = elasticWith(ofRecords);

    await getPlacesWithoutRecord(elastic);
    await getPlacesWithoutRecord(elastic);
    expect(search).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledWith(expect.objectContaining({
      index: expect.arrayContaining(['place-objects', 'person-objects']) as string[],
      size: 0,
      aggs: { addresses: { terms: expect.objectContaining({ field: 'identifier' }) as object } },
    }));

    vi.advanceTimersByTime(60 * 60 * 1000 + 1);
    await getPlacesWithoutRecord(elastic);
    expect(search).toHaveBeenCalledTimes(2);
  });

  it('fails when the list is not whole, and asks again the next time', async () => {
    const cut = elasticWith({ sum_other_doc_count: 12, buckets: ofRecords.buckets });
    await expect(getPlacesWithoutRecord(cut.elastic)).rejects.toThrow('could not all be read');

    const stopped = { search: vi.fn(() => Promise.resolve({ timed_out: true, _shards: { failed: 0 }, aggregations: { addresses: ofRecords } })) };
    await expect(getPlacesWithoutRecord(stopped as unknown as Client)).rejects.toThrow('could not all be read');

    const { elastic, search } = elasticWith(ofRecords);
    expect((await getPlacesWithoutRecord(elastic))(stockholm)).toBe(true);
    expect(search).toHaveBeenCalledTimes(1);
  });
});
