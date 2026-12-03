import type { FacetValues } from '@knaw-huc/faceted-search-react';
import { type Tab } from '../fields/tabs';
import { indices } from '../indices';

/**
 * The facets of a tab, in the selected values of all tabs. The documents have their facets under
 * their own key (`ead`), the other tabs under their name and the key (`persons.occupation`), so
 * that each tab remembers its own selection. A key without a tab that the index of the tab also
 * has, such as the date, is shared.
 */
export function toTabFacets(selected: FacetValues | undefined, tab: Tab): FacetValues | undefined {
  const { hierarchyFacets, rangeFacets } = indices[tab];
  const keys = [...Object.keys(hierarchyFacets), ...Object.keys(rangeFacets)];
  const ofTab = keys.flatMap((key) => {
    const values = selected?.[toTabFacetKey(tab, key)] ?? selected?.[key];
    return values?.length ? [[key, values] as const] : [];
  });
  return ofTab.length > 0 ? Object.fromEntries(ofTab) : undefined;
}

/** The key of a facet of a tab in the url and in the selected values */
export function toTabFacetKey(tab: Tab, key: string): string {
  return `${tab}.${key}`;
}
