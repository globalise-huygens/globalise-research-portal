import type { SearchHit } from '@elastic/elasticsearch/lib/api/types';
import { asArray } from '@globalise/common';
import { tabDefinitions, type RecordsTab } from '../../fields/tabs';
import { toLastLevel } from '../../hierarchy/paths';
import { toYears } from '../dateText';
import type { Labels } from '../indexTypes';
import { toPreferredLabel } from './preferredLabel';
import type { ElasticRecord, RecordSearchResult } from './recordsTypes';

// As many types, occupations and statuses as a result names; after them it says how many more there are
const maxDetails = 3;
// As many other names: they are short, and a concept is known by them
const maxOtherNames = 8;

/**
 * A record as a row of the result list (glob-portal-infomodel#159): its years, its name, and one
 * line with its types and, for a place, the places that it is part of (`parents`). The index has
 * its types as the ways to them, of the ids of records; `labels` has the labels of those records
 * (getLabelledIds) and of the parents. What has no value or no label is left out.
 */
export function toRecordResult(
  tab: RecordsTab,
  hit: SearchHit<ElasticRecord>,
  labels: Labels = new Map(),
  parents: readonly string[] = [],
): RecordSearchResult {
  const source = hit._source ?? {};
  const { id = hit._id!, dateBegin, dateEnd } = source;
  const { details, more } = getShownIds(tab, source);
  // A place can be part of more than one place, of different kinds: an island and a government.
  // In the order of their names: the ways to a place come in no order
  const partOf = toLabels(parents, labels).sort((a, b) => a.localeCompare(b));
  const title = toPreferredLabel(source) ?? id;
  const otherNames = tabDefinitions[tab].otherNames ? [...new Set(toValues(source.title))].filter((name) => name !== title) : [];

  return {
    id,
    type: tabDefinitions[tab].icon,
    title,
    period: toYears([...toValues(dateBegin), ...toValues(dateEnd)]),
    subline: [
      ...toLabels(details, labels),
      ...(more > 0 ? [`+${more}`] : []),
      ...otherNames.slice(0, maxOtherNames),
      ...(otherNames.length > maxOtherNames ? [`+${otherNames.length - maxOtherNames}`] : []),
      ...(partOf.length > 0 ? [`part of ${partOf.join(', ')}`] : []),
    ],
  };
}

/** The ids in a record that its result shows by their labels */
export function getLabelledIds(tab: RecordsTab, hit: SearchHit<ElasticRecord>): string[] {
  return getShownIds(tab, hit._source ?? {}).details;
}

// The first types of a record, and how many more it has. A type is at the end of every way to
// it, and can be in two fields, as an occupation is among the statuses: it counts once
function getShownIds(tab: RecordsTab, source: ElasticRecord) {
  const { details = [] } = tabDefinitions[tab];
  const ids = [...new Set(details.flatMap((field) => toValues(source[field]).map(toLastLevel)))];
  return { details: ids.slice(0, maxDetails), more: Math.max(ids.length - maxDetails, 0) };
}

const toLabels = (ids: readonly string[], labels: Labels) => ids.flatMap((id) => labels.get(id) ?? []);

// The values of a field: the index has one value as it is, and more as a list
const toValues = (value: unknown) => asArray(value).filter((item): item is string => typeof item === 'string' && item !== '');
