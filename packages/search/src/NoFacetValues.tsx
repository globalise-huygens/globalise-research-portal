import { isFilterText } from './elasticsearch/facetItems';
import classes from './NoFacetValues.module.css';

/** In place of the values of a facet that has none for the search, or none with the text that is searched */
export default function NoFacetValues({ filter }: { filter: string }) {
  return (
    <p className={classes.noValues} role="status" data-test="no-facet-values">
      {isFilterText(filter) ? `No values with “${filter.trim()}”.` : 'No values for these results.'}
    </p>
  );
}
