import type { SortCombinations } from '@elastic/elasticsearch/lib/api/types';
import { tabDefinitions, type Tab } from '../fields/tabs';

/** The orders of a result list. The first is the order of a url without `sort` */
export const sorts = ['relevance', 'oldest', 'newest'] as const;
export type Sort = typeof sorts[number];
export const defaultSort: Sort = sorts[0];

export const sortLabels: Record<Sort, string> = {
  relevance: 'Relevance',
  oldest: 'Oldest first',
  newest: 'Newest first',
};

/**
 * The orders that a tab has: by date only where its results have dates. Not by name: the indexes
 * hold the names as text to search, which Elasticsearch can't sort by.
 */
export function getSorts(tab: Tab): readonly Sort[] {
  return tabDefinitions[tab].dates ? sorts : [defaultSort];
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

/**
 * How Elasticsearch sorts: the oldest by their earliest date, the newest by their latest, of the
 * dates in both date fields. As a result shows its years: a record can have only a first or only
 * a last date, and it is not undated. What has no date comes last, and what has the same date is
 * in order of relevance. Nothing for relevance: so Elasticsearch sorts by itself.
 */
export function toElasticSort(sort: Sort, tab: Tab): SortCombinations[] | undefined {
  const { dates } = tabDefinitions[tab];
  if (!dates || sort === defaultSort) {
    return undefined;
  }
  const oldest = sort === 'oldest';
  return [
    {
      _script: {
        type: 'number',
        order: oldest ? 'asc' : 'desc',
        script: { lang: 'painless', source: dateOfHit, params: { fields: [dates.begin, dates.end], oldest } },
      },
    },
    '_score',
  ];
}
