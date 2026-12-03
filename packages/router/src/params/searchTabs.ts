/**
 * The tabs of the search results, in the order they are shown: the documents, and the records of
 * each object type. `documents` is the tab of a search without a `tab` url parameter.
 */
export const searchTabs = [
  'documents',
  'persons',
  'places',
  'ships',
  'organisations',
  'polities',
  'concepts',
  'conversions',
] as const;

export type SearchTab = typeof searchTabs[number];

export const defaultSearchTab: SearchTab = 'documents';

/** The tabs whose facets have their own url parameters, as in `persons.occupation` */
export type PrefixedSearchTab = Exclude<SearchTab, typeof defaultSearchTab>;

export function isSearchTab(value: unknown): value is SearchTab {
  return searchTabs.includes(value as SearchTab);
}
