import { describe, expect, it } from 'vitest';
import { tabFacets } from '../fields/facets';
import { atOrBelowQuery, itselfQuery, toTreeQuery } from '../hierarchy/pathQueries';
import { toFacetFilters, toYears, withoutFacet } from './facetFilters';
import { hasPart } from './joinedValues';
import { overlapsYears } from './yearRange';

describe(toFacetFilters.name, () => {
  it('filters a list by any of the selected values: the values of one facet are alternatives', () => {
    expect(toFacetFilters(tabFacets.ships, { owner: ['voc', 'jan'] })).toEqual([{ terms: { shipOwner: ['voc', 'jan'] } }]);
  });

  it('has a filter per facet with a selection: every one of them has to fit', () => {
    expect(toFacetFilters(tabFacets.ships, { owner: ['voc'], departure: ['place:texel'], arrival: [] })).toEqual([
      { terms: { shipOwner: ['voc'] } },
      { terms: { 'shipDeparture.tree': ['place:texel'] } },
    ]);
  });

  it('filters a tree of records by the ways to the ticked levels, which everything at or below a level has', () => {
    expect(toFacetFilters(tabFacets.persons, { occupation: ['thesaurus:by-activity|thesaurus:military', 'thesaurus:sailor'] }))
      .toEqual([toTreeQuery('personOccupation.tree', ['thesaurus:by-activity|thesaurus:military', 'thesaurus:sailor'])]);
  });

  it('tells the row of a level itself, whose way ends where the levels below it would start, from the level', () => {
    const [filter] = toFacetFilters(tabFacets.persons, { occupation: ['thesaurus:military|', 'thesaurus:sailor'] });

    expect(filter).toEqual({
      bool: {
        should: [atOrBelowQuery('personOccupation.tree', ['thesaurus:sailor']), itselfQuery('personOccupation.tree', 'thesaurus:military')],
        minimum_should_match: 1,
      },
    });
  });

  it('filters a hierarchy by the path of a value, which every document below it has', () => {
    expect(toFacetFilters(tabFacets.documents, { ead: ['a|b'] })).toEqual([{ terms: { 'eadIdPaths.tree': ['a|b'] } }]);
  });

  it('filters the documents by the years that their dates overlap', () => {
    expect(toFacetFilters(tabFacets.documents, { date: ['1680:1690'] })).toEqual([overlapsYears('dateBegin', 'dateEnd', 1680, 1690)]);
  });

  it('filters the documents by a settlement as a part of what the index joins: Jambi is also Batavia,Jambi', () => {
    expect(toFacetFilters(tabFacets.documents, { settlement: ['Jambi', 'Timor'] })).toEqual([{
      bool: { should: [hasPart('settlement', 'Jambi', ','), hasPart('settlement', 'Timor', ',')], minimum_should_match: 1 },
    }]);
    expect(toFacetFilters(tabFacets.documents, { language: ['fra', 'lat'] })).toEqual([{ terms: { language: ['fra', 'lat'] } }]);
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
