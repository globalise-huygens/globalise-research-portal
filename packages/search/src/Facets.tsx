import { type FacetDefinition, tabFacets, toStateKey } from './fields/facets';
import HierarchyFacet from './HierarchyFacet';
import RangeFacet from './RangeFacet';
import TermsFacet from './TermsFacet';
import { useActiveIndex } from './utils/useActiveIndex';

/**
 * The facets of the open tab (fields/facets.ts). `filter` is the text of the search field above
 * them: the facets with values list the ones that have it.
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
    </>
  );
}

function FacetRendering({ facet, stateKey, filter }: { facet: FacetDefinition; stateKey: string; filter: string }) {
  switch (facet.type) {
    case 'hierarchy':
      return <HierarchyFacet facet={facet} stateKey={stateKey} filter={filter}/>;
    case 'terms':
      return <TermsFacet facet={facet} stateKey={stateKey} filter={filter}/>;
    case 'range':
      return <RangeFacet facet={facet} stateKey={stateKey}/>;
  }
}
