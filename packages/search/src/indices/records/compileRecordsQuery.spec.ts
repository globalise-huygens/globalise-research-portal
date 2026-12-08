import { describe, expect, it } from 'vitest';
import { getQuery } from '@knaw-huc/searchfield';
import { fieldRegistry } from '../../fields/fieldRegistry';
import type { RecordsTab } from '../../fields/tabs';
import type { ResolvedQuery } from '../resolvedQuery';
import { overlapsYears } from '../../elasticsearch/yearRange';
import compileRecordsQuery from './compileRecordsQuery';

const soldier = 'c0000000-0000-0000-0000-000000000001';
const sergeant = 'c0000000-0000-0000-0000-000000000002';
const swaardecroon = 'https://id.globalise.nl/hdl:20.500.14722/person:Person_26454';
const siam = 'https://id.globalise.nl/hdl:20.500.14722/polity:Polity_10';
const amsterdam = 'https://id.globalise.nl/hdl:20.500.14722/place:GLOB2_937';
const fluit = 'c0000000-0000-0000-0000-000000000003';
// A place that the gazetteer does not have, by its address at GeoNames
const stockholm = 'http://sws.geonames.org/2673730/';

// The records whose dates overlap the years; one date of a record stands for both (yearRange.spec)
const inYears = (from: number, to: number) => overlapsYears('dateBegin', 'dateEnd', from, to, { orOneDate: true });

// What the reference data says about the pills of the queries below
const resolved: ResolvedQuery = {
  concepts: {
    'profession|text|soldaat': { ids: [soldier], withNarrower: [soldier, sergeant] },
    'concept|text|soldaat': { ids: [soldier], withNarrower: [soldier, sergeant] },
    [`concept|record|thesaurus:${soldier}`]: { ids: [soldier], withNarrower: [soldier, sergeant] },
    'concept|text|eenhoorn': { ids: [], withNarrower: [] },
    'concept|text|fluit': { ids: [fluit], withNarrower: [fluit] },
    // Two concepts with the text in a label
    'concept|text|militair': { ids: [soldier, sergeant], withNarrower: [soldier, sergeant] },
  },
  names: {
    'polity|text|siam': ['Ayutthaya', 'Siam'],
    [`polity|record|${siam}`]: ['Ayutthaya', 'Siam', 'Thonburi'],
  },
  records: {
    [`place|record|${amsterdam}`]: [{ id: 'place:GLOB2_937', localId: 'GLOB2_937', identifiers: ['GLOB2_937-old', 'http://sws.geonames.org/2759794'] }],
    'place|text|batavia': [{ id: 'place:GLOB2_894', localId: 'GLOB2_894', identifiers: [] }, { id: 'place:GLOB_12', localId: 'GLOB_12', identifiers: [] }],
    [`person|record|${swaardecroon}`]: [{ id: 'person:Person_26454', localId: 'Person_26454', identifiers: [] }],
    'place|text|nergens': [],
    [`place|record|${stockholm}`]: [{ id: stockholm, localId: stockholm, identifiers: [] }],
  },
  // The schemes of the thesaurus with the text in their label
  values: {
    'scheme|text|occupations': ['thesaurus:scheme-1'],
    'scheme|text|nothing': [],
  },
};

function compile(source: string, tab: RecordsTab, expansions?: Record<string, string[]>) {
  const { query, diagnostics } = getQuery(source, { fields: fieldRegistry });
  expect(diagnostics.filter(({ severity }) => severity === 'error'), source).toEqual([]);
  return compileRecordsQuery(query!, { tab, resolved, expansions });
}

// A record or concept anywhere in a way of a field: itself, or what is below it
const inWays = (field: string, id: string) => ({ match_phrase: { [field]: id } });
const anyOf = (queries: object[]) => ({ bool: { should: queries, minimum_should_match: 1 } });

describe('plain words', () => {
  it('searches a word in the names of the records', () => {
    expect(compile('batavia', 'ships')).toEqual({ match_phrase: { title: { query: 'batavia' } } });
  });

  it('searches a word with a hyphen as its parts next to each other, and keeps the boost of terms in brackets', () => {
    expect(compile('van-diemen', 'persons')).toEqual({ match_phrase: { title: { query: 'van-diemen' } } });
    expect(compile('(jan piet)^2', 'persons')).toMatchObject({ bool: { boost: 2 } });
  });

  it('searches a phrase, a wildcard, a fuzzy word and a regular expression in the names', () => {
    expect(compile('"prins eugenius"', 'ships')).toEqual({ match_phrase: { title: { query: 'prins eugenius' } } });
    expect(compile('Bat*', 'ships')).toEqual({ prefix: { title: { value: 'bat' } } });
    expect(compile('b?tavia', 'ships')).toEqual({ wildcard: { title: { value: 'b?tavia' } } });
    expect(compile('batavia~1', 'ships')).toEqual({ fuzzy: { title: { value: 'batavia', fuzziness: 1 } } });
    expect(compile('/bata.+/', 'ships')).toEqual({ regexp: { title: { value: 'bata.+' } } });
  });

  it('combines words as the query does', () => {
    expect(compile('jan pietersz', 'persons')).toEqual({
      bool: { must: [{ match_phrase: { title: { query: 'jan' } } }, { match_phrase: { title: { query: 'pietersz' } } }] },
    });
    expect(compile('jan OR piet', 'persons')).toEqual({
      bool: { should: [{ match_phrase: { title: { query: 'jan' } } }, { match_phrase: { title: { query: 'piet' } } }], minimum_should_match: 1 },
    });
    expect(compile('jan NOT piet', 'persons')).toEqual({
      bool: { must: [{ match_phrase: { title: { query: 'jan' } } }, { bool: { must_not: [{ match_phrase: { title: { query: 'piet' } } }] } }] },
    });
  });

  it('searches a word by its selected spelling variants too', () => {
    expect(compile('eugeni', 'ships', { eugeni: ['eugenius', 'prins eugeen'] })).toEqual({
      bool: {
        should: [
          { match_phrase: { title: { query: 'eugeni' } } },
          { match_phrase: { title: { query: 'eugenius' } } },
          { match_phrase: { title: { query: 'prins eugeen' } } },
        ],
        minimum_should_match: 1,
      },
    });
  });

  it('searches a phrase in quotes without spelling variants', () => {
    expect(compile('"eugeni"', 'ships', { eugeni: ['eugenius'] })).toEqual({ match_phrase: { title: { query: 'eugeni' } } });
  });

  it('finds a polity by the names of its rulers too, as whole words', () => {
    expect(compile('"Arung Palakka"', 'polities')).toEqual({
      bool: {
        should: [
          { match_phrase: { title: { query: 'Arung Palakka' } } },
          { match_phrase: { related: { query: 'Arung Palakka' } } },
        ],
        minimum_should_match: 1,
      },
    });
  });
});

describe('fields', () => {
  it('searches the value of the field of the tab in the names, without spelling variants', () => {
    expect(compile('person:"Hendrick Swaardecroon"', 'persons')).toEqual({ match_phrase: { title: { query: 'Hendrick Swaardecroon' } } });
    expect(compile('ship:(batavia OR zeeland*)', 'ships', { batavia: ['battavia'] })).toEqual({
      bool: { should: [{ match_phrase: { title: { query: 'batavia' } } }, { prefix: { title: { value: 'zeeland' } } }], minimum_should_match: 1 },
    });
    expect(compile('title:batavia', 'places')).toEqual({ match_phrase: { title: { query: 'batavia' } } });
  });

  it('finds a picked record of the tab by its id', () => {
    expect(compile(`@{person|${swaardecroon}|Hendrick Swaardecroon}`, 'persons')).toEqual({ ids: { values: ['person:Person_26454'] } });
    expect(compile(`person:@{person|${swaardecroon}|Hendrick Swaardecroon}`, 'persons')).toEqual({ ids: { values: ['person:Person_26454'] } });
  });

  it('finds the places with a name of a polity', () => {
    const places = (...names: string[]) => ({
      bool: { should: names.map((name) => ({ match_phrase: { title: { query: name } } })), minimum_should_match: 1 },
    });
    expect(compile('polity:Siam', 'places')).toEqual(places('Ayutthaya', 'Siam'));
    expect(compile(`@{polity|${siam}|Siam}`, 'places')).toEqual(places('Ayutthaya', 'Siam', 'Thonburi'));
    // A polity that was not looked up is searched by the name it was written with
    expect(compile('polity:Mataram', 'places')).toEqual({ match_phrase: { title: { query: 'Mataram' } } });
  });

  it('finds the persons with a name of a polity as a whole value, whatever its capitals', () => {
    expect(compile('polity:Siam', 'persons')).toEqual({
      bool: {
        should: ['Ayutthaya', 'Siam'].map((name) => ({ term: { 'personPolity.tree': { value: name, case_insensitive: true } } })),
        minimum_should_match: 1,
      },
    });
  });

  it('finds the records with a picked place in a way to their places: the place, or a place within it, also by its address elsewhere', () => {
    expect(compile(`@{place|${amsterdam}|Amsterdam}`, 'persons')).toEqual(anyOf([
      inWays('place', 'place:GLOB2_937'),
      inWays('place', 'http://sws.geonames.org/2759794'),
    ]));
  });

  it('finds the records with a place that the gazetteer does not have by its address elsewhere', () => {
    expect(compile(`@{place|${stockholm}|Stockholm}`, 'persons')).toEqual(inWays('place', stockholm));
  });

  // Lodewijk, 8 December: a + for every filter. A row of "Place" on the Places tab is what is
  // within a place, and so is its pill there, as on the other tabs
  it('finds a picked place on the Places tab with the places within it, the place itself first', () => {
    const picked = anyOf([
      { ids: { values: ['place:GLOB2_937'], boost: 100 } },
      inWays('place', 'place:GLOB2_937'),
      inWays('place', 'http://sws.geonames.org/2759794'),
    ]);
    expect(compile(`@{place|${amsterdam}|Amsterdam}`, 'places')).toEqual(picked);
    expect(compile(`place:@{place|${amsterdam}|Amsterdam}`, 'places')).toEqual(picked);
    // A typed name is still searched in the names of the places
    expect(compile('place:amsterdam', 'places')).toEqual({ match_phrase: { title: { query: 'amsterdam' } } });
  });

  it('finds the places of a country by its name as a whole value, whatever its capitals, or by a wildcard', () => {
    expect(compile('country:indonesia', 'places')).toEqual({ term: { placeCountry: { value: 'indonesia', case_insensitive: true } } });
    expect(compile('country:"Sri Lanka"', 'places')).toEqual({ term: { placeCountry: { value: 'Sri Lanka', case_insensitive: true } } });
    expect(compile('country:ind*', 'places')).toEqual({ wildcard: { placeCountry: { value: 'ind*', case_insensitive: true } } });
    expect(compile('country:(India OR Japan)', 'places')).toEqual(anyOf(['India', 'Japan']
      .map((value) => ({ term: { placeCountry: { value, case_insensitive: true } } }))));
    expect(compile('country:*', 'places')).toEqual({ exists: { field: 'placeCountry' } });
  });

  it('finds the concepts of a scheme or a collection: a picked one by its id, a typed one by the schemes with that label', () => {
    expect(compile('@{scheme|thesaurus:scheme-2|Commodities}', 'concepts')).toEqual({ terms: { 'conceptScheme.tree': ['thesaurus:scheme-2'] } });
    expect(compile('scheme:occupations', 'concepts')).toEqual({ terms: { 'conceptScheme.tree': ['thesaurus:scheme-1'] } });
    expect(compile('scheme:nothing', 'concepts')).toEqual({ match_none: {} });
    const collection = 'https://id.globalise.nl/hdl:20.500.14722/thesaurus:collection-1';
    expect(compile(`@{collection|${collection}|Ritual}`, 'concepts')).toEqual({ terms: { conceptCollection: [collection] } });
    expect(compile('scheme:*', 'concepts')).toEqual({ exists: { field: 'conceptScheme' } });
  });

  it('finds the records that name a picked record as a whole value: by its identifier at the end', () => {
    // The owners of a ship are named as `actor:Person_…`, the rulers of a polity by a placeholder label
    expect(compile(`@{person|${swaardecroon}|Hendrick Swaardecroon}`, 'ships')).toEqual({ regexp: { shipOwner: { value: '.*[: ]Person_26454' } } });
    expect(compile(`@{person|${swaardecroon}|Hendrick Swaardecroon}`, 'polities')).toEqual({ regexp: { polityRuler: { value: '.*[: ]Person_26454' } } });
  });

  it('finds the records that name a record with a name, in every field that names such records', () => {
    expect(compile('place:batavia', 'ships')).toEqual(anyOf(['place:GLOB2_894', 'place:GLOB_12']
      .flatMap((id) => ['place', 'shipDeparture', 'shipArrival'].map((field) => inWays(field, id)))));
    expect(compile('place:nergens', 'ships')).toEqual({ match_none: {} });
    expect(compile('place:*', 'conversions')).toEqual({ exists: { field: 'place' } });
  });

  it('finds the records of the other types with a concept as their type, or a concept below it', () => {
    expect(compile('concept:fluit', 'ships')).toEqual(inWays('shipClassification', `thesaurus:${fluit}`));
    expect(compile('concept:fluit', 'polities')).toEqual(anyOf(['polityType', 'polityDynastyClassification']
      .map((field) => inWays(field, `thesaurus:${fluit}`))));
  });

  it('finds the persons with a concept in a way to their concepts: the narrower ones have it there too', () => {
    expect(compile('profession:soldaat', 'persons')).toEqual(inWays('personOccupation', `thesaurus:${soldier}`));
    expect(compile('concept:soldaat', 'persons')).toEqual(anyOf(['personOccupation', 'personStatus', 'personIdentity', 'personRelation']
      .map((field) => inWays(field, `thesaurus:${soldier}`))));
  });

  it('finds the records with any of the concepts that a text is a label of', () => {
    expect(compile('concept:militair', 'ships')).toEqual(anyOf([soldier, sergeant].map((id) => inWays('shipClassification', `thesaurus:${id}`))));
  });

  it('finds the concept itself and its narrower concepts on the Concepts tab, by the ways to them', () => {
    const concepts = inWays('conceptPath', `thesaurus:${soldier}`);
    expect(compile('concept:soldaat', 'concepts')).toEqual(concepts);
    expect(compile('profession:soldaat', 'concepts')).toEqual(concepts);
    expect(compile(`@{concept|thesaurus:${soldier}|soldier}`, 'concepts')).toEqual(concepts);
  });

  it('finds nothing for a concept that the thesaurus does not have', () => {
    expect(compile('concept:eenhoorn', 'concepts')).toEqual({ match_none: {} });
    expect(compile('concept:eenhoorn', 'persons')).toEqual({ match_none: {} });
  });

  it('finds the records whose dates overlap the years, also those with only a first or a last date', () => {
    expect(compile('year:1700-1710', 'ships')).toEqual(inYears(1700, 1710));
    expect(JSON.stringify(compile('year:1700-1710', 'ships'))).toContain('"must_not":[{"exists":{"field":"dateEnd"}}]');
  });

  it('searches "any" of a field: every record of the tab, or every record with a value', () => {
    expect(compile('ship:*', 'ships')).toEqual({ match_all: {} });
    expect(compile('profession:*', 'persons')).toEqual({ exists: { field: 'personOccupation' } });
    expect(compile('year:*', 'ships')).toEqual({
      bool: { should: [{ exists: { field: 'dateBegin' } }, { exists: { field: 'dateEnd' } }], minimum_should_match: 1 },
    });
  });

  it('combines a field with words and years', () => {
    expect(compile('ship:batavia year:1700 NOT jacht', 'ships')).toEqual({
      bool: {
        must: [
          { match_phrase: { title: { query: 'batavia' } } },
          inYears(1700, 1700),
          { bool: { must_not: [{ match_phrase: { title: { query: 'jacht' } } }] } },
        ],
      },
    });
  });
});

describe('what a tab can’t search', () => {
  it('is a field of the records of another tab', () => {
    expect(compile('country:Indonesia', 'persons')).toBeNull();
    expect(compile('scheme:occupations', 'places')).toBeNull();
  });

  it('is no query at all', () => {
    expect(compile('doctype:letter', 'ships')).toBeNull();
    expect(compile('ship:batavia doctype:letter', 'ships')).toBeNull();
    expect(compile('(peper nagelen)~5', 'places')).toBeNull();
    expect(compile('person:jan', 'places')).toBeNull();
  });
});
