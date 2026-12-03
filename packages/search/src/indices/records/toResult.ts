import type { SearchHit } from '@elastic/elasticsearch/lib/api/types';
import { tabDefinitions, type RecordsTab } from '../../fields/tabs';
import { toPreferredLabel } from './preferredLabel';
import type { ElasticRecord, RecordSearchResult } from './recordsTypes';

export function toRecordResult(tab: RecordsTab, hit: SearchHit<ElasticRecord>): RecordSearchResult {
  const { id = hit._id!, title = [], description = [] } = hit._source ?? {};
  const label = toPreferredLabel(hit._source ?? {}) ?? id;
  return {
    id,
    type: tabDefinitions[tab].icon,
    title: label,
    names: [...new Set(title)].filter((name) => name !== label),
    description: description.join('\n\n').trim() || undefined,
  };
}
