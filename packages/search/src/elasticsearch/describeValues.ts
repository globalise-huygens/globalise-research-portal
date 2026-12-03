import type { Client } from '@elastic/elasticsearch';
import { getValue } from '@globalise/common';
import { byRecordType, pillOfRecordType, type TermsFacet } from '../fields/facets';
import { toRecordId } from '../indices/pills';
import { toConceptUris } from '../indices/records/recordUris';
import { getGeonamesPlaces } from '../places/geonamesPlaces.server';
import { toFieldText, toPill } from '../suggestions/pillText';
import type { FacetItem } from './facetItems';
import { findRecords, type FoundRecord } from './findLabels';
import { fetchPrefLabels } from './thesaurusRecord';
import { createTimedCache, oneHour } from './timedCache';

/**
 * How a value of a facet is shown: its label, and what "add to search" writes for it. And the
 * other names of its record, by which the search field above the facets finds it too
 */
export type ShownValue = Pick<FacetItem, 'label' | 'pill'> & { names?: readonly string[] };

/**
 * How the values of a list facet are shown (fields/facets.ts): a name as it is, the id of a record
 * by the label of its record (a place without a record by its name at GeoNames), a concept scheme
 * by the label of its record in the thesaurus. A value without a label is not shown: the answer
 * has none for it.
 *
 * `values` are values of the index. `asked` are values that a request came with, the selected
 * ones: they can be anything, so less is done and kept for them.
 */
export default async function describeValues(
  elastic: Client,
  facet: TermsFacet,
  values: readonly string[],
  asked: readonly string[] = [],
): Promise<(value: string) => ShownValue | undefined> {
  switch (facet.values) {
    case 'names':
      return (value) => (value ? { label: value, pill: facet.pill && toFieldText(facet.pill, value) } : undefined);
    case 'records': {
      const [records, toGeonamesPlace] = await Promise.all([lookUpRecords(elastic, values, asked), getGeonamesPlaces()]);
      return (value) => {
        const record = records.get(value);
        if (record) {
          return { label: record.label, pill: toRecordPill(facet, record), names: record.names };
        }
        // A place that the gazetteer does not have, by its name at GeoNames. It is no record, so
        // it can be ticked and not added to the search
        const [name] = toGeonamesPlace(value) ?? [];
        return name ? { label: name } : undefined;
      };
    }
    case 'schemes': {
      const labels = await findSchemeLabels([...values, ...asked.filter(isThesaurusAddress)]);
      return (value) => (labels.has(value) ? { label: labels.get(value)! } : undefined);
    }
  }
}

/**
 * The label and the other names of concepts, by their id in the thesaurus: for the levels of a
 * tree, which are not all values of the index. A concept that the index does not have is not in
 * the answer. `ids` are concepts of the thesaurus; `asked` are ids that a request came with, which
 * can be anything.
 */
export async function describeConcepts(
  elastic: Client,
  ids: readonly string[],
  asked: readonly string[] = [],
): Promise<Map<string, Pick<FacetItem, 'label' | 'names'>>> {
  // The index has a concept under either of its addresses; the lookup takes any
  const toAddress = (id: string) => toConceptUris(id)[0];
  const records = await lookUpRecords(elastic, ids.map(toAddress), asked.map(toAddress));
  return new Map([...ids, ...asked].flatMap((id) => {
    const record = records.get(toAddress(id));
    return record ? [[id, { label: record.label, ...(record.names && { names: record.names }) }] as const] : [];
  }));
}

/** A value of a field of places on the globe: its name, and where it is */
export type LocatedValue = { label: string; point: [longitude: number, latitude: number] };

/**
 * Where the places are that the values of a field name: by the coordinates of their record, or
 * for a place that the gazetteer does not have by those of GeoNames. A value without coordinates
 * is not in the answer.
 */
export async function locateValues(elastic: Client, values: readonly string[]): Promise<Map<string, LocatedValue>> {
  const [records, toGeonamesPlace] = await Promise.all([lookUpRecords(elastic, values, []), getGeonamesPlaces()]);
  return new Map(values.flatMap((value): [string, LocatedValue][] => {
    const record = records.get(value);
    if (record) {
      return record.point ? [[value, { label: record.label, point: record.point }]] : [];
    }
    const [name, ...point] = toGeonamesPlace(value) ?? [];
    return name ? [[value, { label: name, point: point as [number, number] }]] : [];
  }));
}

// A record as a pill of the field of the facet, or of the field of its own type
function toRecordPill({ pill }: TermsFacet, record: FoundRecord): string | undefined {
  const field = pill === byRecordType ? pillOfRecordType[record.type ?? ''] : pill;
  return field ? toPill(field, record.id, record.label) : undefined;
}

// The records of the values are kept for a while, also that a value has none: the list of a facet
// is asked for again with every search, and its values are mostly the same
let keptRecords = new Map<string, FoundRecord | null>();
const keepRecordsFor = oneHour / 6;
const maxKeptRecords = 100_000;
let keptSince = Date.now();

// The record of each value that has one. That a value has none is only kept for the values of the
// index: a request can ask for any text, and as many of them as it likes
async function lookUpRecords(
  elastic: Client,
  values: readonly string[],
  asked: readonly string[],
): Promise<ReadonlyMap<string, FoundRecord>> {
  if (Date.now() - keptSince > keepRecordsFor || keptRecords.size > maxKeptRecords) {
    // A new map: a lookup that is waiting for its answer keeps the one it started with
    keptRecords = new Map();
    keptSince = Date.now();
  }
  const kept = keptRecords;
  const all = [...new Set([...values, ...asked])];
  const unknown = all.filter((value) => !kept.has(value));
  const found = unknown.length > 0 ? await findRecords(elastic, unknown) : new Map<string, FoundRecord>();
  const ofIndex = new Set(values);
  unknown.forEach((value) => {
    if (found.has(value) || ofIndex.has(value)) {
      kept.set(value, found.get(value) ?? null);
    }
  });

  return new Map(all.flatMap((value) => {
    const record = found.get(value) ?? kept.get(value);
    return record ? [[value, record] as const] : [];
  }));
}

// A scheme has many concepts, so its record is large: it is given time, and kept for a day
const schemeTimeout = 10_000;
const keptSchemes = createTimedCache({ maxAge: 24 * oneHour, maxEntries: 1000, maxKeyLength: 100 });
// The thesaurus has some twenty schemes and collections; more than this is not asked at once
const maxSchemes = 100;

// The address of a record of the thesaurus, which is what a value of these facets is
const isThesaurusAddress = (value: string) => /^https:\/\/[\w.-]+\/hdl:[\d.]+\/thesaurus:[\da-f-]{36}$/.test(value);

/**
 * The English label of each concept scheme or collection, or its Dutch one. A record that can't be
 * read has no label now, and is asked for again the next time. When none can be read the thesaurus
 * is not there: that is a failure, not a facet without values.
 */
async function findSchemeLabels(ids: readonly string[]): Promise<Map<string, string>> {
  const asked = [...new Set(ids)].slice(0, maxSchemes);
  const labels = await Promise.all(asked.map(async (id) => {
    const uuid = toRecordId(id).localId;
    const label = await keptSchemes(uuid, async () => getValue(await fetchPrefLabels(uuid, schemeTimeout))).catch(() => '');
    return [id, label] as const;
  }));
  const found = new Map(labels.filter(([, label]) => label));
  if (asked.length > 0 && found.size === 0) {
    throw new Error('The names of the concept schemes could not be read from the thesaurus');
  }
  return found;
}
