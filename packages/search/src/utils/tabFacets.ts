import type { FacetValues } from '@knaw-huc/faceted-search-react';
import { tabFacets, toStateKey } from '../fields/facets';
import type { Tab } from '../fields/tabs';

/**
 * The selected values of the facets of a tab, by the key of the facet, out of the selected values
 * of all tabs. Each tab remembers its own selection; the date is shared (`toStateKey`).
 */
export function toTabFacets(selected: FacetValues | undefined, tab: Tab): FacetValues | undefined {
  const ofTab = tabFacets[tab].flatMap((facet) => {
    const values = selected?.[toStateKey(tab, facet)];
    return values?.length ? [[facet.key, values] as const] : [];
  });
  return ofTab.length > 0 ? Object.fromEntries(ofTab) : undefined;
}
