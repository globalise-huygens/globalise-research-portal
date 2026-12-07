import { IconClose, IconEntityDocument } from '@globalise/design';
import { Button } from 'react-aria-components';
import { useQuery } from '@tanstack/react-query';
import { useFacets } from '@knaw-huc/faceted-search-react';
import { toYears } from './elasticsearch/facetFilters';
import { unknownLabel } from './elasticsearch/facetItems';
import { type FacetDefinition, tabFacets, toStateKey } from './fields/facets';
import facetValueLabelsQueryOptions from './queries/facetValueLabelsQueryOptions';
import { useActiveIndex } from './utils/useActiveIndex';
import classes from './Selection.module.css';

type SelectedFacet = {
  facet: FacetDefinition;
  // The key of the facet in the url
  stateKey: string;
  values: string[];
};

/**
 * The chips of the selected filters. Only those of the open tab: every tab remembers its own, and
 * the date is shared by the tabs that have dates. A tab without filters keeps the room of the
 * chips while another tab has them, so that the tabs stay under the pointer that goes from one
 * to the other. Above the results the chips are on one line; with `wraps`, in the panel of the
 * filters on a phone, they go on as many lines as they need.
 */
export default function Selection({ wraps = false }: { wraps?: boolean }) {
  const activeIndex = useActiveIndex();
  const { facetValues, removeFacetValue } = useFacets();
  const selected = tabFacets[activeIndex].flatMap((facet): SelectedFacet[] => {
    const stateKey = toStateKey(activeIndex, facet);
    const values = facetValues[stateKey] ?? [];
    return values.length > 0 ? [{ facet, stateKey, values }] : [];
  });

  const filterCount = selected.reduce((count, { values }) => count + values.length, 0);
  // Removes the filters and leaves the query; the library's own "clear" empties the query as well
  const clearFilters = () => selected.forEach(({ stateKey, values }) =>
    values.forEach((value) => removeFacetValue(stateKey, value)));

  if (!filterCount) {
    const hasFiltersElsewhere = Object.values(facetValues).some((values) => values.length > 0);
    return hasFiltersElsewhere ? <div className={classes.room}/> : null;
  }

  return (
    <section className={classes.selection} aria-label="Selected filters" data-wraps={wraps || undefined}>
      <Button className={classes.clear} onClick={clearFilters}>
        Clear {filterCount} {filterCount === 1 ? 'filter' : 'filters'}
      </Button>

      <div className={classes.facets}>
        {selected.map((facet) =>
          <SelectedFacetValues key={facet.stateKey} {...facet} onRemove={(value) => removeFacetValue(facet.stateKey, value)}/>)}
      </div>
    </section>
  );
}

function SelectedFacetValues({ facet, values, onRemove }: SelectedFacet & { onRemove: (value: string) => void }) {
  const activeIndex = useActiveIndex();
  // The labels are asked here and not taken from the list of the facet, which is not always on
  // the page (a narrow screen), and does not always have the value
  const { data: labels, isPending, isError } = useQuery({
    ...facetValueLabelsQueryOptions(activeIndex, facet.key, values),
    enabled: facet.type !== 'range',
  });

  const toLabel = (value: string) => {
    if (facet.type === 'range') {
      return toYears(value)?.join('–') ?? value;
    }
    if (labels?.[value]) {
      return labels[value];
    }
    if (isPending || isError) {
      return isError ? 'label not loaded' : '…';
    }
    // A value without a label is an id, which says nothing: the chip then says that it has none
    return unknownLabel;
  };

  return values.map((value) => (
    <div key={value} className={classes.facet} data-test="selected-filter">
      <IconEntityDocument aria-hidden="true"/>

      <span>
        <span className={classes.name}>{facet.label}: </span>{toLabel(value)}
      </span>

      <Button aria-label={`Remove the filter ${facet.label}: ${toLabel(value)}`} onClick={() => onRemove(value)}>
        <IconClose aria-hidden="true"/>
      </Button>
    </div>
  ));
}
