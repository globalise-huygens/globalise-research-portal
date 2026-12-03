import { describe, expect, it } from 'vitest';
import { tabFacets } from '../fields/facets';
import { toConceptUris } from '../indices/records/recordUris';
import { toFacetFilters, toYears, withoutFacet } from './facetFilters';
import { overlapsYears } from './yearRange';

describe(toFacetFilters.name, () => {
  it('filters a list by any of the selected values: the values of one facet are alternatives', () => {
    expect(toFacetFilters(tabFacets.ships, { owner: ['voc', 'jan'] })).toEqual([{ terms: { shipOwner: ['voc', 'jan'] } }]);
  });

  it('has a filter per facet with a selection: every one of them has to fit', () => {
    expect(toFacetFilters(tabFacets.ships, { owner: ['voc'], departure: ['texel'], arrival: [] })).toEqual([
      { terms: { shipOwner: ['voc'] } },
      { terms: { shipDeparture: ['texel'] } },
    ]);
  });

  it('filters a tree of concepts by the level at the end of a way: by the values that it stands for', () => {
    const below: Record<string, string[]> = { military: ['uri:military', 'uri:soldier'], sailor: ['uri:sailor'] };
    const filters = toFacetFilters(tabFacets.persons, { occupation: ['by-activity|military', 'sailor'] },
      (facet, { id }) => (facet.key === 'occupation' ? below[id] : []));

    expect(filters).toEqual([{ terms: { 'personOccupation.tree': ['uri:military', 'uri:soldier', 'uri:sailor'] } }]);
  });

  it('tells the row of a level itself, whose way ends where the levels below it would start, from the level', () => {
    const asked: unknown[] = [];
    toFacetFilters(tabFacets.persons, { occupation: ['by-activity|military|', 'by-activity|military'] }, (_facet, level) => {
      asked.push(level);
      return [];
    });

    expect(asked).toEqual([{ id: 'military', itself: true }, { id: 'military', itself: false }]);
  });

  it('finds nothing for a level that stands for no value of the field', () => {
    expect(toFacetFilters(tabFacets.persons, { occupation: ['a|b'] }, () => [])).toEqual([{ terms: { 'personOccupation.tree': [] } }]);
  });

  it('filters by the concept itself when nothing says what is below it, also for a value that is an address', () => {
    const address = 'https://id.globalise.nl/hdl:20.500.14722/thesaurus:soldier';
    expect(toFacetFilters(tabFacets.persons, { occupation: [address] })).toEqual([
      { terms: { 'personOccupation.tree': toConceptUris('soldier') } },
    ]);
  });

  it('filters a hierarchy by the path of a value, which every document below it has', () => {
    expect(toFacetFilters(tabFacets.documents, { ead: ['a|b'] })).toEqual([{ terms: { 'eadIdPaths.tree': ['a|b'] } }]);
  });

  it('filters the documents by the years that their dates overlap', () => {
    expect(toFacetFilters(tabFacets.documents, { date: ['1680:1690'] })).toEqual([overlapsYears('startDate', 'endDate', 1680, 1690)]);
  });

  it('filters the records by years too, and counts one date of a record as both', () => {
    expect(toFacetFilters(tabFacets.ships, { date: ['1680:1690'] }))
      .toEqual([overlapsYears('dateBegin', 'dateEnd', 1680, 1690, { orOneDate: true })]);
  });

  it('skips what is no facet of the index, and a period that is none', () => {
    expect(toFacetFilters(tabFacets.places, { date: ['1680:1690'], colour: ['red'] })).toEqual([]);
    expect(toFacetFilters(tabFacets.ships, { date: ['long ago'] })).toEqual([]);
    expect(toFacetFilters(tabFacets.ships)).toEqual([]);
  });
});

describe(toYears.name, () => {
  it('reads the years of a period', () => {
    expect(toYears('1680:1690')).toEqual([1680, 1690]);
    expect(toYears('1680')).toBeUndefined();
    expect(toYears('1680:99999')).toBeUndefined();
    expect(toYears(undefined)).toBeUndefined();
  });
});

describe(withoutFacet.name, () => {
  it('leaves out the values of one facet, which its own values are not counted with', () => {
    expect(withoutFacet({ type: ['fluit'], place: ['a'] }, 'type')).toEqual({ place: ['a'] });
    expect(withoutFacet(undefined, 'type')).toBeUndefined();
  });
});
