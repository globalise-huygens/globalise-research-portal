import { describe, expect, it } from 'vitest';
import { tabFacets } from '../fields/facets';
import { toRuntimeMappings } from './storedFields';

describe(toRuntimeMappings.name, () => {
  it('reads the fields that an index has with its records but can\'t search, at the time of the search', () => {
    expect(Object.keys(toRuntimeMappings(tabFacets.places) ?? {})).toEqual(['placeCountry']);
    expect(Object.keys(toRuntimeMappings(tabFacets.organisations) ?? {})).toEqual(['organizationClassification']);
    expect(toRuntimeMappings(tabFacets.places)?.placeCountry).toMatchObject({ type: 'keyword', script: { params: { field: 'placeCountry' } } });
  });

  it('is nothing for an index that can search all the fields of its facets', () => {
    expect(toRuntimeMappings(tabFacets.ships)).toBeUndefined();
    expect(toRuntimeMappings(tabFacets.documents)).toBeUndefined();
  });
});
