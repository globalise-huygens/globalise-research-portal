import type { SortCombinations } from '@elastic/elasticsearch/lib/api/types';
import { tabDefinitions, type Tab } from '../fields/tabs';

/** The orders of a result list. The first is the order of a url without `sort` */
export const sorts = ['relevance', 'oldest', 'newest', 'inventory'] as const;
export type Sort = typeof sorts[number];
export const defaultSort: Sort = sorts[0];

export const sortLabels: Record<Sort, string> = {
  relevance: 'Relevance',
  oldest: 'Oldest first',
  newest: 'Newest first',
  inventory: 'Inventory number',
};

/**
 * The orders that a tab has: by date where its results have dates, by inventory number where they
 * have one. Not by name: the indexes hold the names as text to search, which Elasticsearch can't
 * sort by.
 */
export function getSorts(tab: Tab): readonly Sort[] {
  const { dates, archiveOrder } = tabDefinitions[tab];
  return sorts.filter((sort) => sort === defaultSort || (sort === 'inventory' ? archiveOrder : dates));
}

/** The order that the url asks for, when the tab has it; otherwise by relevance */
export function toSort(sort: string | undefined, tab: Tab): Sort {
  return getSorts(tab).find((known) => known === sort) ?? defaultSort;
}

// The earliest or the latest of the dates of a hit, in milliseconds. A hit without dates gets the
// value that sorts last. In Painless, the script language of Elasticsearch
const dateOfHit = `
  boolean oldest = params.oldest;
  long found = oldest ? Long.MAX_VALUE : Long.MIN_VALUE;
  for (def field : params.fields) {
    for (def date : doc[field]) {
      long millis = date.toInstant().toEpochMilli();
      if (oldest ? millis < found : millis > found) {
        found = millis;
      }
    }
  }
  return found;
`;

// The number that an inventory number starts with: 11008 of "11008B". As text, "10000" would come
// before "1053". What has no number sorts last
const leadingNumber = `
  if (doc[params.field].size() == 0) {
    return Integer.MAX_VALUE;
  }
  String value = doc[params.field].value;
  int end = 0;
  while (end < value.length() && Character.isDigit(value.charAt(end))) {
    end++;
  }
  return end > 0 && end < 10 ? Integer.parseInt(value.substring(0, end)) : Integer.MAX_VALUE;
`;

const byScript = (source: string, params: object, order: 'asc' | 'desc'): SortCombinations =>
  ({ _script: { type: 'number', order, script: { lang: 'painless', source, params } } });

/**
 * How Elasticsearch sorts. Nothing for relevance: so Elasticsearch sorts by itself.
 * - By date: the oldest by their earliest date, the newest by their latest, of the dates in both
 *   date fields. As a result shows its years: a record can have only a first or only a last date,
 *   and it is not undated. What has no date comes last, and what has the same date is in order of
 *   relevance.
 * - By inventory number: by the number, then the letter after it, then the place in the volume.
 */
export function toElasticSort(sort: Sort, tab: Tab): SortCombinations[] | undefined {
  const { dates, archiveOrder } = tabDefinitions[tab];
  if (sort === 'inventory') {
    return archiveOrder && [
      byScript(leadingNumber, { field: archiveOrder.number }, 'asc'),
      { [archiveOrder.number]: 'asc' },
      { [archiveOrder.within]: 'asc' },
    ];
  }
  if (!dates || sort === defaultSort) {
    return undefined;
  }
  const oldest = sort === 'oldest';
  return [byScript(dateOfHit, { fields: [dates.begin, dates.end], oldest }, oldest ? 'asc' : 'desc'), '_score'];
}
