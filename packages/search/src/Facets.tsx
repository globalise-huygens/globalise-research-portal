import { lazy, Suspense } from 'react';
import { type FacetDefinition, tabFacets, toStateKey } from './fields/facets';
import { tabDefinitions } from './fields/tabs';
import HierarchyFacet from './HierarchyFacet';
import RangeFacet from './RangeFacet';
import TermsFacet from './TermsFacet';
import { useActiveIndex } from './utils/useActiveIndex';

// The globe comes with the outlines of the land, and only the tabs with coordinates show it
const ResultsGlobe = lazy(() => import('./ResultsGlobe'));

/**
 * The facets of the open tab (fields/facets.ts). `filter` is the text of the search field above
 * them: the facets with values list the ones that have it. A tab whose results have coordinates
 * shows them on a globe under its facets.
 */
export default function Facets({ filter }: { filter: string }) {
  const activeIndex = useActiveIndex();

  return (
    <>
      {tabFacets[activeIndex].map((facet) => {
        const stateKey = toStateKey(activeIndex, facet);
        // The key has the tab: another tab starts with its own lists, not with those of this one
        return <FacetRendering key={`${activeIndex}.${facet.key}`} facet={facet} stateKey={stateKey} filter={filter}/>;
      })}
      {/* Its own boundary: while the globe is fetched, the rest of the page stays */}
      {tabDefinitions[activeIndex].coordinates && <Suspense><ResultsGlobe/></Suspense>}
    </>
  );
}

function FacetRendering({ facet, stateKey, filter }: { facet: FacetDefinition; stateKey: string; filter: string }) {
  switch (facet.type) {
    case 'hierarchy':
    case 'concepts':
      return <HierarchyFacet facet={facet} stateKey={stateKey} filter={filter}/>;
    case 'terms':
      return <TermsFacet facet={facet} stateKey={stateKey} filter={filter}/>;
    case 'range':
      return <RangeFacet facet={facet} stateKey={stateKey}/>;
  }
}
