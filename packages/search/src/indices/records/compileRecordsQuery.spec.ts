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
    // Looked up with what the fields of the conversions hold of it: one unit, and no commodity
    'concept|text|maat': { ids: [soldier], withNarrower: [soldier, sergeant], held: { conversionUnit: ['unit:el'], conversionCommodity: [] } },
    'concept|text|leeg': { ids: [soldier], withNarrower: [soldier], held: { conversionUnit: [], conversionCommodity: [] } },
  },
  names: {
    'polity|text|siam': ['Ayutthaya', 'Siam'],
    [`polity|record|${siam}`]: ['Ayutthaya', 'Siam', 'Thonburi'],
  },
  records: {
    [`place|record|${amsterdam}`]: [{ localId: 'GLOB2_937', identifiers: ['http://sws.geonames.org/2759794'] }],
    'place|text|batavia': [{ localId: 'GLOB2_894', identifiers: [] }, { localId: 'GLOB_12', identifiers: [] }],
    [`person|record|${swaardecroon}`]: [{ localId: 'Person_26454', identifiers: [] }],
    'place|text|nergens': [],
  },
};

function compile(source: string, tab: RecordsTab, expansions?: Record<string, string[]>) {
  const { query, diagnostics } = getQuery(source, { fields: fieldRegistry });
  expect(diagnostics.filter(({ severity }) => severity === 'error'), source).toEqual([]);
  return compileRecordsQuery(query!, { tab, resolved, expansions });
}

const uris = (id: string) => [
  `https://data.globalise.huygens.knaw.nl/hdl:20.500.14722/thesaurus:${id}`,
  `https://id.globalise.nl/hdl:20.500.14722/thesaurus:${id}`,
];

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
          { regexp: { related: { value: '(.*[ ,.;:()\\-])?Arung Palakka([ ,.;:()\\-].*)?', case_insensitive: true } } },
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
        should: ['Ayutthaya', 'Siam'].map((name) => ({ term: { personPolity: { value: name, case_insensitive: true } } })),
        minimum_should_match: 1,
      },
    });
  });

  it('finds the records that name a picked record: by its identifier at the end, and by its addresses elsewhere', () => {
    expect(compile(`@{place|${amsterdam}|Amsterdam}`, 'persons')).toEqual({
      bool: {
        should: [
          { regexp: { place: { value: '.*[: ]GLOB2_937' } } },
          { terms: { place: ['http://sws.geonames.org/2759794', 'http://sws.geonames.org/2759794/'] } },
        ],
        minimum_should_match: 1,
      },
    });
    // The owners of a ship are named as `actor:Person_…`, the rulers of a polity by a placeholder label
    expect(compile(`@{person|${swaardecroon}|Hendrick Swaardecroon}`, 'ships')).toEqual({ regexp: { shipOwner: { value: '.*[: ]Person_26454' } } });
    expect(compile(`@{person|${swaardecroon}|Hendrick Swaardecroon}`, 'polities')).toEqual({ regexp: { polityRuler: { value: '.*[: ]Person_26454' } } });
  });

  it('finds the records that name a record with a name, in every field that names such records', () => {
    expect(compile('place:batavia', 'ships')).toEqual({
      bool: {
        should: ['GLOB2_894', 'GLOB_12'].flatMap((id) => ['place', 'shipDeparture', 'shipArrival']
          .map((field) => ({ regexp: { [field]: { value: `.*[: ]${id}` } } }))),
        minimum_should_match: 1,
      },
    });
    expect(compile('place:nergens', 'ships')).toEqual({ match_none: {} });
    expect(compile('place:*', 'conversions')).toEqual({ exists: { field: 'place' } });
  });

  it('finds the records of the other types with a concept as their type', () => {
    expect(compile('concept:fluit', 'ships')).toEqual({ terms: { shipClassification: uris(fluit) } });
    expect(compile('concept:fluit', 'polities')).toEqual({
      bool: {
        should: ['polityType', 'polityDynastyClassification'].map((field) => ({ terms: { [field]: uris(fluit) } })),
        minimum_should_match: 1,
      },
    });
  });

  it('finds the persons with a concept or a narrower one, by either address of the concept', () => {
    expect(compile('profession:soldaat', 'persons')).toEqual({
      terms: { 'personOccupation.tree': [...uris(soldier), ...uris(sergeant)] },
    });
    expect(compile('concept:soldaat', 'persons')).toEqual({
      bool: {
        should: ['personOccupation.tree', 'personStatus', 'personIdentity', 'personRelation']
          .map((field) => ({ terms: { [field]: [...uris(soldier), ...uris(sergeant)] } })),
        minimum_should_match: 1,
      },
    });
  });

  it('searches a field by what it holds of the concepts, when that was looked up: not by every concept of the thesaurus', () => {
    expect(compile('concept:maat', 'conversions')).toEqual({ terms: { conversionUnit: ['unit:el'] } });
    expect(compile('concept:leeg', 'conversions')).toEqual({ match_none: {} });
  });

  it('finds the concept itself and its narrower concepts on the Concepts tab', () => {
    const concepts = { ids: { values: [`thesaurus:${soldier}`, `thesaurus:${sergeant}`] } };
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
    expect(compile('profession:*', 'persons')).toEqual({ exists: { field: 'personOccupation.tree' } });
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
  it('is no query at all', () => {
    expect(compile('doctype:letter', 'ships')).toBeNull();
    expect(compile('ship:batavia doctype:letter', 'ships')).toBeNull();
    expect(compile('(peper nagelen)~5', 'places')).toBeNull();
    expect(compile('person:jan', 'places')).toBeNull();
  });
});
