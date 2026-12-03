import { lazy, Suspense } from 'react';
import { type FacetDefinition, findFacet, tabFacets, toStateKey } from './fields/facets';
import { tabDefinitions } from './fields/tabs';
import HierarchyFacet from './HierarchyFacet';
import RangeFacet from './RangeFacet';
import TermsFacet from './TermsFacet';
import { useActiveIndex } from './utils/useActiveIndex';

// The globe comes with the outlines of the land, and not every tab has it
const ResultsGlobe = lazy(() => import('./ResultsGlobe'));

/**
 * The facets of the open tab (fields/facets.ts). `filter` is the text of the search field above
 * them: the facets with values list the ones that have it. A tab with a globe shows it as the
 * last of its facets (Lodewijk, 3 December): a click on it sets the place facet of the tab.
 */
export default function Facets({ filter }: { filter: string }) {
  const activeIndex = useActiveIndex();
  const { globe } = tabDefinitions[activeIndex];
  const placeFacet = globe === undefined ? undefined : findFacet(activeIndex, globe);

  return (
    <>
      {tabFacets[activeIndex].filter((facet) => !(facet.type === 'terms' && facet.hidden)).map((facet) => (
        // The key has the tab: another tab starts with its own lists, not with those of this one
        <FacetRendering key={`${activeIndex}.${facet.key}`} facet={facet} stateKey={toStateKey(activeIndex, facet)} filter={filter}/>
      ))}
      {/* Its own boundary: while the globe is fetched, the rest of the page stays */}
      {placeFacet && <Suspense key={`${activeIndex}.globe`}><ResultsGlobe stateKey={toStateKey(activeIndex, placeFacet)}/></Suspense>}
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
