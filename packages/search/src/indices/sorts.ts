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

/**
 * How Elasticsearch sorts: the oldest by their first date, the newest by their last. What has no
 * date comes last, and what has the same date is in order of relevance. Nothing for relevance: so
 * Elasticsearch sorts by itself.
 */
export function toElasticSort(sort: Sort, tab: Tab): SortCombinations[] | undefined {
  const { dates } = tabDefinitions[tab];
  if (!dates || sort === defaultSort) {
    return undefined;
  }
  const byDate: SortCombinations = sort === 'oldest'
    ? { [dates.begin]: { order: 'asc', mode: 'min', missing: '_last' } }
    : { [dates.end]: { order: 'desc', mode: 'max', missing: '_last' } };
  return [byDate, '_score'];
}
