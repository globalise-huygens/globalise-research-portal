import type { Client } from '@elastic/elasticsearch';
import { getValue } from '@globalise/common';
import { byRecordType, pillOfRecordType, type TermsFacet } from '../fields/facets';
import { toRecordId } from '../indices/pills';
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
 * by the label of its record, a concept scheme by the label of its record in the thesaurus. A
 * value without a label is not shown: the answer has none for it.
 */
export default async function describeValues(
  elastic: Client,
  facet: TermsFacet,
  values: readonly string[],
): Promise<(value: string) => ShownValue | undefined> {
  switch (facet.values) {
    case 'names':
      return (value) => (value ? { label: value, pill: facet.pill && toFieldText(facet.pill, value) } : undefined);
    case 'records': {
      const records = await lookUpRecords(elastic, values);
      return (value) => {
        const record = records.get(value);
        return record ? { label: record.label, pill: toRecordPill(facet, record), names: record.names } : undefined;
      };
    }
    case 'schemes': {
      const labels = await findSchemeLabels(values);
      return (value) => (labels.has(value) ? { label: labels.get(value)! } : undefined);
    }
  }
}

// A record as a pill of the field of the facet, or of the field of its own type
function toRecordPill({ pill }: TermsFacet, record: FoundRecord): string | undefined {
  const field = pill === byRecordType ? pillOfRecordType[record.type ?? ''] : pill;
  return field ? toPill(field, record.id, record.label) : undefined;
}

// The records of the values are kept for a while, also that a value has none: the list of a facet
// is asked for again with every search, and its values are mostly the same
const keptRecords = new Map<string, FoundRecord | null>();
const keepRecordsFor = oneHour / 6;
const maxKeptRecords = 100_000;
let keptSince = Date.now();

async function lookUpRecords(elastic: Client, values: readonly string[]): Promise<ReadonlyMap<string, FoundRecord | null>> {
  if (Date.now() - keptSince > keepRecordsFor || keptRecords.size > maxKeptRecords) {
    keptRecords.clear();
    keptSince = Date.now();
  }
  const unknown = values.filter((value) => !keptRecords.has(value));
  if (unknown.length > 0) {
    const found = await findRecords(elastic, unknown);
    unknown.forEach((value) => keptRecords.set(value, found.get(value) ?? null));
  }
  return keptRecords;
}

// A scheme has many concepts, so its record is large: it is given time, and kept for a day
const schemeTimeout = 10_000;
const keptSchemes = createTimedCache({ maxAge: 24 * oneHour, maxEntries: 1000, maxKeyLength: 100 });

// The English label of each concept scheme or collection, or its Dutch one. A record that can't be
// read has no label now, and is asked for again the next time
async function findSchemeLabels(ids: readonly string[]): Promise<Map<string, string>> {
  const labels = await Promise.all(ids.map(async (id) => {
    const uuid = toRecordId(id).localId;
    const label = await keptSchemes(uuid, async () => getValue(await fetchPrefLabels(uuid, schemeTimeout))).catch(() => '');
    return [id, label] as const;
  }));
  return new Map(labels.filter(([, label]) => label));
}
