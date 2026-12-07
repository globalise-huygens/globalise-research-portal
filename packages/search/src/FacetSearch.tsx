import { Button, Input, SearchField } from 'react-aria-components';
import { IconClose, IconSearch } from '@globalise/design';
import classes from './FacetSearch.module.css';

export const facetSearchPlaceholder = 'Search the filters';

type FacetSearchProps = {
  value: string;
  onChange: (value: string) => void;
  // The field takes the focus when it comes on the page: the panel of a phone that was opened to search
  autoFocus?: boolean;
};

/** The search field above the facets: it searches the values of all facets of the open tab at once */
export default function FacetSearch({ value, onChange, autoFocus = false }: FacetSearchProps) {
  return (
    <SearchField className={classes.facetSearch} aria-label="Search the values of the filters" data-test="facet-search"
      value={value} onChange={onChange} autoFocus={autoFocus}>
      <IconSearch aria-hidden="true"/>
      <Input className={classes.input} placeholder={facetSearchPlaceholder}/>
      <Button className={classes.clear} aria-label="Clear the search of the filters">
        <IconClose aria-hidden="true"/>
      </Button>
    </SearchField>
  );
}
