import type { Client } from '@elastic/elasticsearch';
import type { AggregationsStringTermsAggregate, AggregationsStringTermsBucket } from '@elastic/elasticsearch/lib/api/types';
import { searchTimeout } from '../elasticsearch/searchMessages';
import { createTimedCache, oneHour } from '../elasticsearch/timedCache';
import { recordIndexes } from '../fields/tabs';
import { toGeonamesId } from './geonames';

// More addresses at GeoNames than the records have as an identifier: 1,518 on 9 December 2026
const maxAddresses = 50_000;

// Which places have a record changes with a new index, not with a search
const cached = createTimedCache({ maxAge: oneHour, maxEntries: 1, maxKeyLength: 10 });

/**
 * Whether a value is the address of a place at GeoNames that no record has as an identifier. Such a
 * place has no record to look up: the persons name some 8,000 of them, mostly birthplaces, which
 * are shown by their name at GeoNames (geonamesPlaces.server.ts). The addresses that do have a
 * record are read from the indexes in one small request, and kept for an hour.
 */
export async function getPlacesWithoutRecord(elastic: Client): Promise<(value: string) => boolean> {
  const withRecord = await cached('records', () => findGeonamesRecords(elastic));
  return (value) => {
    const id = toGeonamesId(value);
    return id !== undefined && !withRecord.has(id);
  };
}

// The numbers at GeoNames that a record has as an identifier
async function findGeonamesRecords(elastic: Client): Promise<ReadonlySet<string>> {
  const answer = await elastic.search({
    index: recordIndexes,
    // An index that is being built again is not there for a moment
    ignore_unavailable: true,
    size: 0,
    timeout: searchTimeout,
    aggs: { addresses: { terms: { field: 'identifier', size: maxAddresses, include: 'https?://sws\\.geonames\\.org/.*' } } },
  });
  const addresses = answer.aggregations?.addresses as AggregationsStringTermsAggregate | undefined;
  // Part of the list is no list of what has a record: a place that is not on it could have one
  if (!addresses || answer.timed_out || answer._shards.failed > 0 || (addresses.sum_other_doc_count ?? 0) > 0) {
    throw new Error('The places of GeoNames with a record could not all be read');
  }
  return new Set((addresses.buckets as AggregationsStringTermsBucket[]).flatMap(({ key }) => toGeonamesId(key as string) ?? []));
}
