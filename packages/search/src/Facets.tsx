import { type Facet, facets } from '@globalise/router';
import { tabDefinitions } from './fields/tabs';
import { indices } from './indices';
import HierarchyFacet from './HierarchyFacet';
import RangeFacet from './RangeFacet';
import { useActiveIndex } from './utils/useActiveIndex';
import classes from './Facets.module.css';

/** The facets of the open tab: the ones that its index has */
export default function Facets() {
  const activeIndex = useActiveIndex();
  const { hierarchyFacets, rangeFacets } = indices[activeIndex];
  const facetsOfTab = facets.filter(({ key }) => key in hierarchyFacets || key in rangeFacets);

  if (facetsOfTab.length === 0) {
    return <p className={classes.noFacets} data-test="no-facets">No filters for {tabDefinitions[activeIndex].results} yet.</p>;
  }

  return (
    <>
      {facetsOfTab.map((facet) =>
        <FacetRendering key={facet.key} facet={facet}/>)}
    </>
  );
}

function FacetRendering({ facet }: { facet: Facet }) {
  switch (facet.type) {
    case 'hierarchy':
      return <HierarchyFacet facetKey={facet.key}/>;
    case 'range':
      return <RangeFacet facetKey={facet.key}/>;
  }
}
