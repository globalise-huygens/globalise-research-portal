import type { Client } from '@elastic/elasticsearch';
import { recordsTabs, tabDefinitions } from '../fields/tabs';
import type { Labels } from '../indices/indexTypes';
import { toRecordId } from '../indices/pills';
import { type NamedRecord, toPreferredLabel } from '../indices/records/preferredLabel';
import { searchTimeout } from './searchMessages';

const recordIndexes = recordsTabs.map((tab) => tabDefinitions[tab].index);

/**
 * The labels of records by their ids: of the concepts and places that a result names. One request
 * for all ids of a page of results. A record that is not in an index has no label, and when the
 * lookup fails none has: the labels are one line of a result, which is worth showing without it.
 */
export default async function findLabels(elastic: Client, ids: readonly string[]): Promise<Labels> {
  // The id of a record in its index is the last part of its address
  const documentIds = [...new Set(ids.map((id) => toRecordId(id).documentId))];
  if (documentIds.length === 0) {
    return new Map();
  }
  const found = await elastic.search<NamedRecord>({
    index: recordIndexes,
    // An index that is being built again is not there for a moment
    ignore_unavailable: true,
    size: documentIds.length,
    _source: ['label', 'title'],
    timeout: searchTimeout,
    query: { ids: { values: documentIds } },
  }).catch(() => undefined);
  const labels = new Map(found?.hits.hits.map((hit) => [hit._id!, toPreferredLabel(hit._source ?? {})]));

  return new Map(ids.flatMap((id) => {
    const label = labels.get(toRecordId(id).documentId);
    return label ? [[id, label] as const] : [];
  }));
}
