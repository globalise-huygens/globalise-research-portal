import { Button, Input, SearchField } from 'react-aria-components';
import { IconClose, IconSearch } from '@globalise/design';
import classes from './FacetSearch.module.css';

type FacetSearchProps = {
  value: string;
  onChange: (value: string) => void;
};

/**
 * The search field above the facets: it searches the values of all facets of the open tab at
 * once (the design of glob-portal-infomodel#158 has it as "Search the properties").
 */
export default function FacetSearch({ value, onChange }: FacetSearchProps) {
  return (
    <SearchField className={classes.facetSearch} aria-label="Search the values of the filters" data-test="facet-search"
      value={value} onChange={onChange}>
      <IconSearch aria-hidden="true"/>
      <Input className={classes.input} placeholder="Search the properties"/>
      <Button className={classes.clear} aria-label="Clear the search of the filters">
        <IconClose aria-hidden="true"/>
      </Button>
    </SearchField>
  );
}
