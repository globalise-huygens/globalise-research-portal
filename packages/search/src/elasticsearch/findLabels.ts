import type { Client } from '@elastic/elasticsearch';
import { recordsTabs, tabDefinitions } from '../fields/tabs';
import type { Labels } from '../indices/indexTypes';
import { toRecordId } from '../indices/pills';
import { type NamedRecord, toPreferredLabel } from '../indices/records/preferredLabel';

const recordIndexes = recordsTabs.map((tab) => tabDefinitions[tab].index);

/**
 * The labels of records by their ids: of the concepts and places that a result names. One request
 * for all ids of a page of results. A record that is not in an index has no label.
 */
export default async function findLabels(elastic: Client, ids: readonly string[]): Promise<Labels> {
  // The id of a record in its index is the last part of its address
  const documentIds = [...new Set(ids.map((id) => toRecordId(id).documentId))];
  if (documentIds.length === 0) {
    return new Map();
  }
  const { hits } = await elastic.search<NamedRecord>({
    index: recordIndexes,
    size: documentIds.length,
    _source: ['label', 'title'],
    query: { ids: { values: documentIds } },
  });
  const labels = new Map(hits.hits.map((hit) => [hit._id!, toPreferredLabel(hit._source ?? {})]));

  return new Map(ids.flatMap((id) => {
    const label = labels.get(toRecordId(id).documentId);
    return label ? [[id, label] as const] : [];
  }));
}
