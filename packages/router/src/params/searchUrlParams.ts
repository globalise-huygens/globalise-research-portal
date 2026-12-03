import { asArray } from '@globalise/common';
import { asString } from './urlParams.ts';
import { facets, type FacetKey } from './facetDefinitions.ts';
import { defaultSearchTab, isSearchTab, type PrefixedSearchTab, type SearchTab } from './searchTabs.ts';

export type SearchUrlParams = {
  q?: string;
  sort?: string;
  page?: number;
  // How many results a page has; without it, the first of the sizes
  size?: SearchPageSize;
  // The open tab; without it, the documents
  tab?: SearchTab;
} & FacetUrlParams & TabFacetUrlParams;

/** How many results a page of the search can have; the first is the size of a url without `size` */
export const searchPageSizes = [10, 25, 50] as const;
export type SearchPageSize = typeof searchPageSizes[number];
export const defaultSearchPageSize: SearchPageSize = searchPageSizes[0];

export type FacetUrlParams = Partial<Record<FacetKey, string[]>>;

/**
 * The facets of a tab other than the documents, with the tab before their key: `persons.occupation`.
 * So each tab remembers its own selection. Which keys a tab has is up to the search.
 */
export type TabFacetUrlParams = Record<TabFacetKey, string[]>;
export type TabFacetKey = `${PrefixedSearchTab}.${string}`;

export function validateSearchUrlParams(params: Record<string, unknown>): SearchUrlParams {
  return {
    q: asString(params.q),
    sort: asString(params.sort),
    page: asPage(params.page),
    size: asPageSize(params.size),
    tab: asTab(params.tab),
    ...validateFacets(params),
    ...validateTabFacets(params),
  };
}

/**
 * Extract {@link facets} by their key from a record as an array of strings
 */
export function validateFacets(params: Record<string, unknown>): FacetUrlParams {
  const validated: FacetUrlParams = {};
  for (const { key } of facets) {
    const values = asValues(params[key]);
    if (values.length) {
      validated[key] = values;
    }
  }
  return validated;
}

/**
 * Extract the facets of the tabs: every parameter whose key is a tab, a dot and a name
 */
export function validateTabFacets(params: Record<string, unknown>): TabFacetUrlParams {
  const validated: TabFacetUrlParams = {};
  for (const [key, value] of Object.entries(params)) {
    if (isTabFacetKey(key) && asValues(value).length) {
      validated[key] = asValues(value);
    }
  }
  return validated;
}

export function isTabFacetKey(key: string): key is TabFacetKey {
  const [tab, name, ...rest] = key.split('.');
  return isSearchTab(tab) && tab !== defaultSearchTab && /^[a-z][a-z_]{0,39}$/i.test(name ?? '') && rest.length === 0;
}

function asValues(value: unknown): string[] {
  return asArray(value)
    .map(asString)
    .filter((item): item is string => !!item);
}

function asPage(value: unknown): number | undefined {
  const page = Number(asString(value));
  return Number.isInteger(page) && page > 1 ? page : undefined;
}

// The first size is that of a url without one, so it is not written
function asPageSize(value: unknown): SearchPageSize | undefined {
  const size = Number(asString(value));
  return searchPageSizes.find((known) => known === size && known !== defaultSearchPageSize);
}

// The documents are the tab of a url without one, so they are not written
function asTab(value: unknown): SearchTab | undefined {
  return isSearchTab(value) && value !== defaultSearchTab ? value : undefined;
}
