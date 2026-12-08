import type { SortCombinations } from '@elastic/elasticsearch/lib/api/types';
import { tabDefinitions, type Tab } from '../fields/tabs';

/** The orders of a result list. The first is the order of a url without `sort` */
export const sorts = ['relevance', 'oldest', 'newest', 'inventory', 'inventory-desc'] as const;
export type Sort = typeof sorts[number];
export const defaultSort: Sort = sorts[0];

export const sortLabels: Record<Sort, string> = {
  relevance: 'Relevance',
  oldest: 'Oldest first',
  newest: 'Newest first',
  // Of the inventory numbers
  inventory: 'Lowest first',
  'inventory-desc': 'Highest first',
};

/** The orders by inventory number: from the first volume of the archive to the last, and back */
export const isByInventory = (sort: Sort) => sort === 'inventory' || sort === 'inventory-desc';

/**
 * The orders that a tab has: by date where its results have dates, by inventory number where they
 * have one. Not by name: the indexes hold the names as text to search, which Elasticsearch can't
 * sort by.
 */
export function getSorts(tab: Tab): readonly Sort[] {
  const { dates, archiveOrder } = tabDefinitions[tab];
  return sorts.filter((sort) => sort === defaultSort || (isByInventory(sort) ? archiveOrder : dates));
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
// before "1053". What has no number sorts last, whichever way the order goes (`params.last`)
const leadingNumber = `
  if (doc[params.field].size() == 0) {
    return params.last;
  }
  String value = doc[params.field].value;
  int end = 0;
  while (end < value.length() && Character.isDigit(value.charAt(end))) {
    end++;
  }
  return end > 0 && end < 10 ? Integer.parseInt(value.substring(0, end)) : params.last;
`;

const byScript = (source: string, params: object, order: 'asc' | 'desc'): SortCombinations =>
  ({ _script: { type: 'number', order, script: { lang: 'painless', source, params } } });

/**
 * How Elasticsearch sorts. Nothing for relevance: so Elasticsearch sorts by itself.
 * - By date: the oldest by their earliest date, the newest by their latest, of the dates in both
 *   date fields. As a result shows its years: a record can have only a first or only a last date,
 *   and it is not undated. What has no date comes last, and what has the same date is in order of
 *   relevance.
 * - By inventory number: by the number it starts with, then by the whole of it, so that a volume
 *   with a letter comes right after the one without (1053, 1053A, 1053B, 1054), then by the place
 *   in the volume. The highest first is that order the other way round, all of it: the last
 *   document of the last volume is first.
 */
export function toElasticSort(sort: Sort, tab: Tab): SortCombinations[] | undefined {
  const { dates, archiveOrder } = tabDefinitions[tab];
  if (isByInventory(sort)) {
    const order = sort === 'inventory' ? 'asc' : 'desc';
    // An integer that is beyond every number, at the end of the order
    const last = order === 'asc' ? 2 ** 31 - 1 : -1;
    return archiveOrder && [
      byScript(leadingNumber, { field: archiveOrder.number, last }, order),
      { [archiveOrder.number]: order },
      { [archiveOrder.within]: order },
    ];
  }
  if (!dates || sort === defaultSort) {
    return undefined;
  }
  const oldest = sort === 'oldest';
  return [byScript(dateOfHit, { fields: [dates.begin, dates.end], oldest }, oldest ? 'asc' : 'desc'), '_score'];
}
