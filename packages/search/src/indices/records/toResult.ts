import type { SearchHit } from '@elastic/elasticsearch/lib/api/types';
import { asArray } from '@globalise/common';
import { tabDefinitions, type RecordsTab } from '../../fields/tabs';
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
 * line with its types and, for a place, every place that it is part of. Those are ids in the index; `labels`
 * has their labels (getLabelledIds). What has no value or no label is left out.
 */
export function toRecordResult(tab: RecordsTab, hit: SearchHit<ElasticRecord>, labels: Labels = new Map()): RecordSearchResult {
  const source = hit._source ?? {};
  const { id = hit._id!, dateBegin, dateEnd } = source;
  const { details, more, parents } = getShownIds(tab, source);
  // A place can be part of more than one place, of different kinds: an island and a government
  const partOf = toLabels(parents, labels);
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
  const { details, parents } = getShownIds(tab, hit._source ?? {});
  return [...details, ...parents];
}

// The first types of a record, how many more it has, and the places that it is part of
function getShownIds(tab: RecordsTab, source: ElasticRecord) {
  const { details = [], partOf } = tabDefinitions[tab];
  // A value that is in two fields, as an occupation is among the statuses, counts once
  const ids = [...new Set(details.flatMap((field) => toValues(source[field])))];
  return {
    details: ids.slice(0, maxDetails),
    more: Math.max(ids.length - maxDetails, 0),
    parents: partOf ? toValues(source[partOf]) : [],
  };
}

const toLabels = (ids: readonly string[], labels: Labels) => ids.flatMap((id) => labels.get(id) ?? []);

// The values of a field: the index has one value as it is, and more as a list
const toValues = (value: unknown) => asArray(value).filter((item): item is string => typeof item === 'string' && item !== '');
