import type { Client } from '@elastic/elasticsearch';
import type { SearchRequest } from '@elastic/elasticsearch/lib/api/types';
import { recordIndexes } from '../fields/tabs';
import type { Labels } from '../indices/indexTypes';
import { toRecordId } from '../indices/pills';
import { type NamedRecord, toPreferredLabel } from '../indices/records/preferredLabel';
import { toRequestBatches } from './requestSize.server';
import { searchTimeout } from './searchMessages';

// As many records as Elasticsearch gives in one answer
const maxRecords = 10000;

/** The record that a value of a field refers to: its own address, its label, and its type (`Place`) */
export type FoundRecord = {
  id: string;
  label: string;
  type?: string;
  // Its other names and spellings: Batavia for Jakarta
  names?: string[];
  // Where it is, for a place with coordinates
  point?: [longitude: number, latitude: number];
};

type IdentifiedRecord = NamedRecord & {
  id?: string;
  type?: string;
  identifier?: string[];
  geoPoint?: { lon?: number; lat?: number };
};

/**
 * The labels of records by their ids: of the concepts and places that a result names. One request
 * for all ids of a page of results, or as many as their number asks for (`findRecords`). A record
 * that is not in an index has no label, and when the lookup fails none has: the labels are one
 * line of a result, which is worth showing without it.
 */
export default async function findLabels(elastic: Client, ids: readonly string[]): Promise<Labels> {
  const records = await findRecords(elastic, ids).catch(() => new Map<string, FoundRecord>());
  return new Map([...records].map(([id, { label }]) => [id, label]));
}

/**
 * The records that the values of a field refer to. A request names every value, so the values of
 * a facet with many are asked for in as many requests as the search server takes them in
 * (requestSize.server.ts). A field names a record in one of these ways (`toReferences`), and not
 * every field in the way of the record itself:
 * - by its address, of which the last part is its id in the index: `…/place:GLOB2_894`;
 * - by an address with another word before its identifier: `…/actor:Person_1` for `person:Person_1`;
 * - by an address elsewhere that the record has as an identifier: `http://sws.geonames.org/2759794/`;
 * - by the placeholder label of a person, which ends with its identifier.
 * A value without a record in an index is not in the answer.
 */
export async function findRecords(elastic: Client, values: readonly string[]): Promise<Map<string, FoundRecord>> {
  const batches = await toRequestBatches([...new Set(values)], toRecordSearch);
  const found = await Promise.all(batches.map((batch) => findBatch(elastic, batch)));
  return new Map(found.flatMap((records) => [...records]));
}

// The search for the records of values, by each of the names that a value can have for its record
function toRecordSearch(values: readonly string[]): SearchRequest {
  const references = values.map(toReferences);
  return {
    index: recordIndexes,
    // An index that is being built again is not there for a moment
    ignore_unavailable: true,
    // More hits than values: records share an address elsewhere, and a record lists identifiers
    // of other records, which finds it too
    size: Math.min(values.length * 4 + 20, maxRecords),
    _source: ['id', 'label', 'title', 'type', 'identifier', 'geoPoint'],
    timeout: searchTimeout,
    query: {
      bool: {
        should: [
          { ids: { values: references.map(({ documentId }) => documentId) } },
          { terms: { identifier: [...new Set(references.flatMap(({ identifiers }) => identifiers))] } },
        ],
        minimum_should_match: 1,
      },
    },
  };
}

async function findBatch(elastic: Client, values: readonly string[]): Promise<Map<string, FoundRecord>> {
  const found = await elastic.search<IdentifiedRecord>(toRecordSearch(values));

  const byDocumentId = new Map<string, FoundRecord>();
  const byIdentifier = new Map<string, FoundRecord>();
  for (const { _id, _source: source = {} } of found.hits.hits) {
    const label = toPreferredLabel(source);
    if (label) {
      const names = (source.title ?? []).filter((name) => name !== label);
      const { lon, lat } = source.geoPoint ?? {};
      const record: FoundRecord = {
        id: source.id ?? _id!,
        label,
        type: source.type,
        ...(names.length > 0 && { names }),
        ...(typeof lon === 'number' && typeof lat === 'number' && { point: [lon, lat] }),
      };
      byDocumentId.set(_id!, record);
      // Its own identifier is the one in its id. A record also lists identifiers of other records:
      // a polity those of its rulers. Of those only an address elsewhere is a name of the record itself
      byIdentifier.set(toRecordId(_id!).localId, record);
      // Several records can have the same address: a place and the forts and offices in it. The
      // one with the shortest id is the place itself (`GLOB_189`, not `GLOB_189_HUM_1`)
      source.identifier?.filter(isAddress).forEach((address) => {
        const other = byIdentifier.get(address);
        if (!other || isBefore(record.id, other.id)) {
          byIdentifier.set(address, record);
        }
      });
    }
  }

  return new Map(values.flatMap((value) => {
    const { documentId, identifiers } = toReferences(value);
    const record = byDocumentId.get(documentId) ?? identifiers.map((identifier) => byIdentifier.get(identifier)).find(Boolean);
    return record ? [[value, record] as const] : [];
  }));
}

const isAddress = (identifier: string) => identifier.includes('://');

// The order in which records are preferred for the same address: the shortest id, then by the alphabet
const isBefore = (id: string, other: string) => id.length < other.length || (id.length === other.length && id < other);

// The names by which the record of a value can be found: its id in the index, and its identifiers
function toReferences(value: string): { documentId: string; identifiers: string[] } {
  const address = value.replace(/\/$/, '');
  const documentId = address.slice(address.lastIndexOf('/') + 1);
  // `Person_1` of `actor:Person_1` and of "Person Identified by Person_1"
  const identifier = documentId.slice(Math.max(documentId.lastIndexOf(':'), documentId.lastIndexOf(' ')) + 1);
  return { documentId, identifiers: [...new Set([address, identifier])] };
}
