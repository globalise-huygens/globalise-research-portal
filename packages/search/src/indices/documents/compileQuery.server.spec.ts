import { describe, expect, it } from 'vitest';
import { getQuery } from '@knaw-huc/searchfield';
import { fieldRegistry } from '../../fields/fieldRegistry';
import { hasPart } from '../../elasticsearch/joinedValues';
import compileQuery, { type CompileOptions } from './compileQuery.server';
import type { ResolvedQuery } from '../resolvedQuery';

const koopman = 'c0000000-0000-0000-0000-000000000001';
const opperkoopman = 'c0000000-0000-0000-0000-000000000002';
const chinees = 'c0000000-0000-0000-0000-000000000003';

// What the reference data says about the pills of the queries below
const resolved: ResolvedQuery = {
  concepts: {
    'profession|text|koopman': { ids: [koopman], withNarrower: [koopman, opperkoopman] },
    'identity|text|chinees': { ids: [chinees], withNarrower: [chinees] },
    'doctype|text|letter': { ids: ['d0000000-0000-0000-0000-000000000001'], withNarrower: [] },
  },
  names: {
    'person|record|Person_100901': ['Hendrick Swaardecroon', 'Hendrik Swaardecroon'],
    'polity|text|siam': ['Ayutthaya', 'Siam'],
  },
  records: {},
  values: {},
};

function compile(source: string, options: CompileOptions = {}) {
  const { query, diagnostics } = getQuery(source, { fields: fieldRegistry });
  expect(diagnostics.filter(({ severity }) => severity === 'error'), source).toEqual([]);
  return compileQuery(query!, { resolved, ...options });
}

const placeToken = { match: { query: 'ner:Place', analyzer: 'keyword' } };
const inText = (interval: object) => ({ intervals: { annotatedText: interval } });

describe('the queries of task 2', () => {
  it.each([
    'peper',
    '"prins eugenius"',
    'peper nagelen',
    'peper OR nagelen',
    'peper NOT nagelen',
    '(peper OR nagelen) AND Banda',
    'slav*',
    '*javaans*',
    'j?cob',
    'timmerman~1',
    '"slaven Batavia"~5',
    'person:adriaan',
    'person:"Hendrick Swaardecroon"',
    'title:missive',
    'ship:*',
    'event:Payment',
    'event:"Movement & transport"',
    '@{person|Person_100901|Hendrick%20Swaardecroon}',
    'year:1680',
    'year:1680-1690',
    '(place:Batavia event:Payment)~5',
    '(slaa* OR slav* place:*javaans*)~5',
    'batavia NOT IN place:*',
    'batavia NOT IN place',
    'occupation:koopman',
    'ethnicity:Chinees',
    'translation:((pepper cloves)~5) place:Batavia',
    'translation:*',
  ])('compiles %s', (source) => {
    expect(compile(source)).toMatchSnapshot();
  });
});

describe('words', () => {
  it('searches a word with a wildcard or a ~ in small letters, as the index holds its words', () => {
    expect(compile('Slav*')).toEqual({ prefix: { annotatedText: { value: 'slav' } } });
    expect(compile('*Javaans*')).toEqual({ wildcard: { annotatedText: { value: '*javaans*' } } });
    expect(compile('Paerd~1')).toEqual({ fuzzy: { annotatedText: { value: 'paerd', fuzziness: 1 } } });
    expect(compile('(Slav* *Javaans*)~5')).toEqual(inText({
      all_of: { intervals: [{ prefix: { prefix: 'slav' } }, { wildcard: { pattern: '*javaans*' } }], max_gaps: 5, ordered: false },
    }));
  });

  it('searches a word with a hyphen as its parts next to each other, not as either of them', () => {
    expect(compile('gouverneur-generaal')).toEqual({ match_phrase: { annotatedText: { query: 'gouverneur-generaal' } } });
    expect(compile('(gouverneur-generaal raden)~5')).toEqual(inText({
      all_of: {
        intervals: [{ match: { query: 'gouverneur-generaal', max_gaps: 0, ordered: true } }, { match: { query: 'raden', max_gaps: 0, ordered: true } }],
        max_gaps: 5,
        ordered: false,
      },
    }));
  });

  it('searches a regular expression in small letters, but for what follows a backslash', () => {
    expect(compile('/Bata.ia/')).toEqual({ regexp: { annotatedText: { value: 'bata.ia' } } });
    expect(compile('/\\S+Ia\\W/')).toEqual({ regexp: { annotatedText: { value: '\\S+ia\\W' } } });
    expect(compile('(/Bata.ia/ peper)~5')).toEqual(inText({
      all_of: { intervals: [{ regexp: { pattern: 'bata.ia' } }, { match: { query: 'peper', max_gaps: 0, ordered: true } }], max_gaps: 5, ordered: false },
    }));
  });

  it('keeps the boost of terms in brackets', () => {
    expect(compile('(peper nagelen)^2')).toEqual({
      bool: {
        must: [{ bool: { must: [{ match_phrase: { annotatedText: { query: 'peper' } } }, { match_phrase: { annotatedText: { query: 'nagelen' } } }] } }],
        boost: 2,
      },
    });
    expect(compile('(peper OR nagelen)^2')).toMatchObject({ bool: { boost: 2 } });
  });

  it('leaves out a term of only punctuation, which is no word in the index', () => {
    expect(compile('peper - nagelen')).toEqual(compile('peper nagelen'));
    expect(compile('(peper - nagelen)~5')).toEqual(compile('(peper nagelen)~5'));
    expect(compile('(peper -)~5')).toEqual(inText({ match: { query: 'peper', max_gaps: 0, ordered: true } }));
  });
});

describe('spelling variants', () => {
  const expansions = { paard: ['paerd', 'Na-paard'], 'wilde paarden': ['wilde paerden'] };

  it('searches a word with its selected variants, each variant as a phrase', () => {
    expect(compile('paard', { expansions })).toEqual({
      bool: {
        should: [
          { match_phrase: { annotatedText: { query: 'paard' } } },
          { match_phrase: { annotatedText: { query: 'paerd' } } },
          { match_phrase: { annotatedText: { query: 'Na-paard' } } },
        ],
        minimum_should_match: 1,
      },
    });
  });

  it('searches the variants of a word whatever capitals it has', () => {
    expect(compile('Paard', { expansions })).toMatchObject({
      bool: { should: [{ match_phrase: { annotatedText: { query: 'Paard' } } }, {}, {}] },
    });
  });

  it('searches a phrase in quotes as written, also a single word', () => {
    expect(compile('"wilde paarden"', { expansions })).toEqual({ match_phrase: { annotatedText: { query: 'wilde paarden' } } });
    expect(compile('"paard"', { expansions })).toEqual({ match_phrase: { annotatedText: { query: 'paard' } } });
    expect(compile('("paard" zadel)~5', { expansions })).toEqual(compile('("paard" zadel)~5'));
  });

  it('searches the variants of a word inside ( … )~N', () => {
    expect(compile('(paard zadel)~5', { expansions })).toEqual(inText({
      all_of: {
        intervals: [
          {
            any_of: {
              intervals: [
                { match: { query: 'paard', max_gaps: 0, ordered: true } },
                { match: { query: 'paerd', max_gaps: 0, ordered: true } },
                { match: { query: 'Na-paard', max_gaps: 0, ordered: true } },
              ],
            },
          },
          { match: { query: 'zadel', max_gaps: 0, ordered: true } },
        ],
        max_gaps: 5,
        ordered: false,
      },
    }));
  });

  it.each([
    'place:paard',
    'title:paard',
    'paard NOT IN place',
    'paard*',
    'paard~1',
    'containing(type:place, paard)',
  ])('searches no variants in %s', (source) => {
    expect(compile(source, { expansions })).toEqual(compile(source));
  });
});

describe('pills', () => {
  it('finds a picked place by its id in the text', () => {
    const batavia = '@{Place|https://id.globalise.nl/hdl:20.500.14722/place:GLOB2_894|Batavia}';
    expect(compile(batavia)).toEqual(inText({ match: { query: 'placeId:GLOB2_894', analyzer: 'keyword' } }));
  });

  it('finds a place that the gazetteer does not have by its name inside a tagged place: the text has no id for it', () => {
    const compiled = JSON.stringify(compile('@{place|http://sws.geonames.org/2673730/|Stockholm}'));

    expect(compiled).toContain('Stockholm');
    expect(compiled).toContain('ner:Place');
    expect(compiled).not.toContain('placeId:');
  });

  it('finds what is named after a picked place by the id of the place, inside an annotation of that kind only', () => {
    // A place and a word that is named after it (Javaan) have the same id in the text
    expect(compile('@{origin|place:GLOB2_1795|Java}')).toEqual(inText({
      all_of: {
        intervals: [{ match: { query: 'placeId:GLOB2_1795', analyzer: 'keyword' } }],
        filter: { overlapping: { match: { query: 'ner:PersistentItem', analyzer: 'keyword' } } },
      },
    }));
    expect(compile('origin:javaan')).toEqual(inText({
      all_of: {
        intervals: [{ match: { query: 'javaan', max_gaps: 0, ordered: true } }],
        filter: { overlapping: { match: { query: 'ner:PersistentItem', analyzer: 'keyword' } } },
      },
    }));
  });

  it('finds a picked record without an id in the text by the name it was picked with, when it is not in the index', () => {
    expect(compile('@{Ship|ship:DAS_1|Batavia}')).toEqual(inText({
      all_of: {
        intervals: [{ match: { query: 'Batavia', max_gaps: 0, ordered: true } }],
        filter: { overlapping: { match: { query: 'ner:HumanMadeObject', analyzer: 'keyword' } } },
      },
    }));
  });

  it('finds a polity by the place mentions with any of its names', () => {
    expect(compile('polity:Siam')).toEqual(inText({
      all_of: {
        intervals: [{
          any_of: {
            intervals: [
              { match: { query: 'Ayutthaya', max_gaps: 0, ordered: true } },
              { match: { query: 'Siam', max_gaps: 0, ordered: true } },
            ],
          },
        }],
        filter: { overlapping: placeToken },
      },
    }));
  });

  it('finds a concept that the thesaurus does not have nowhere', () => {
    expect(compile('profession:onbekend')).toEqual({ match_none: {} });
  });

  it('finds a document type by the paths of the document only: it has no place in the text', () => {
    expect(compile('doctype:letter')).toEqual({ match_phrase: { documentTypeIdPaths: 'd0000000-0000-0000-0000-000000000001' } });
  });

  it('finds a concept near a word by its ids in the text, with its narrower concepts', () => {
    expect(compile('(profession:koopman Batavia)~5')).toEqual(inText({
      all_of: {
        intervals: [
          {
            any_of: {
              intervals: [
                { match: { query: `personId:${koopman}`, analyzer: 'keyword' } },
                { match: { query: `personId:${opperkoopman}`, analyzer: 'keyword' } },
              ],
            },
          },
          { match: { query: 'Batavia', max_gaps: 0, ordered: true } },
        ],
        max_gaps: 5,
        ordered: false,
      },
    }));
  });

  it('takes a field over the values in its brackets', () => {
    expect(compile('inventory:(1053 OR 1054)')).toEqual({
      bool: {
        should: [
          { term: { inventoryNumber: { value: '1053', case_insensitive: true } } },
          { term: { inventoryNumber: { value: '1054', case_insensitive: true } } },
        ],
        minimum_should_match: 1,
      },
    });
    expect(compile('settlement:(Ternate OR Ambon)')).toEqual({
      bool: { should: [hasPart('settlement', 'Ternate', ','), hasPart('settlement', 'Ambon', ',')], minimum_should_match: 1 },
    });
  });

  it('finds a settlement also in the documents that were sent from more than one: Batavia,Jambi', () => {
    expect(compile('settlement:Jambi')).toEqual(hasPart('settlement', 'Jambi', ','));
    expect(compile('settlement:java*')).toEqual(hasPart('settlement', 'java*', ',', { isPattern: true }));
  });

  it('finds a value of a field as it is, regardless of case, or as a part of it', () => {
    expect(compile('inventory:1053')).toEqual({ term: { inventoryNumber: { value: '1053', case_insensitive: true } } });
    expect(compile('inventory:105*')).toEqual({ wildcard: { inventoryNumber: { value: '105*', case_insensitive: true } } });
    expect(compile('archive:"kamer zeeland"')).toEqual({
      wildcard: { archiveDescription: { value: '*kamer zeeland*', case_insensitive: true } },
    });
  });

  it('finds a picked part of the archive, from the archive facet, by its path', () => {
    expect(compile('@{archive|a%7Cb%7Cc|Deel II Kamer Zeeland}')).toEqual({ term: { 'eadIdPaths.tree': 'a|b|c' } });
  });

  it('finds a language by its code, however it is written: by its English name or by the code itself', () => {
    const french = { term: { language: { value: 'fra', case_insensitive: true } } };
    expect(compile('language:French')).toEqual(french);
    expect(compile('language:fra')).toEqual(french);
    expect(compile('language:"Literary Chinese"')).toEqual({ term: { language: { value: 'lzh', case_insensitive: true } } });
  });

  it('finds the languages whose name or code fits a wildcard, and a code that is not known here by the wildcard itself', () => {
    const fits = (pattern: string) => ({ wildcard: { language: { value: pattern, case_insensitive: true } } });

    expect(compile('language:Fren*')).toEqual({ bool: { should: [{ terms: { language: ['fra'] } }, fits('Fren*')], minimum_should_match: 1 } });
    expect(compile('language:p*')).toEqual({ bool: { should: [{ terms: { language: ['por', 'fas'] } }, fits('p*')], minimum_should_match: 1 } });
    expect(compile('language:qq*')).toEqual(fits('qq*'));
  });

  it('finds "any" language as the documents with a value in it', () => {
    expect(compile('language:*')).toEqual({
      bool: { must: [{ exists: { field: 'language' } }], must_not: [{ term: { language: '' } }] },
    });
  });

  it('finds "any" of a metadata field as the documents with a value in it', () => {
    expect(compile('title:*')).toEqual({ exists: { field: 'title' } });
    expect(compile('year:*')).toEqual({ exists: { field: 'dateBegin' } });
    expect(compile('settlement:*')).toEqual({
      bool: { must: [{ exists: { field: 'settlement' } }], must_not: [{ term: { settlement: '' } }] },
    });
    expect(compile('doctype:*')).toEqual({ exists: { field: 'documentTypeIdPaths' } });
  });

  it('finds "any" of the translation as a document with a word in it, of which no word is marked', () => {
    // Excluded twice: the index marks what a query asks for, not what it excludes
    expect(compile('translation:*')).toEqual({
      bool: { must_not: [{ bool: { must_not: [{ wildcard: { translation: { value: '*' } } }] } }] },
    });
  });

  it('finds "any" of a property of persons as any person mention', () => {
    expect(compile('profession:*')).toEqual({ term: { annotatedText: { value: 'ner:Person' } } });
  });

  it('finds nothing for "any" of a field that has no "any"', () => {
    expect(compile('polity:*')).toEqual({ match_none: {} });
    expect(compile('concept:*')).toEqual({ match_none: {} });
  });

  it('finds an id in the text by a wildcard, as it is written', () => {
    expect(compile('placeId:GLOB2_89*')).toEqual(inText({ wildcard: { pattern: 'placeId:GLOB2_89*', analyzer: 'keyword' } }));
  });

  it('keeps the boost of a pill, whatever the pill is searched as', () => {
    expect(compile('ship:*^2')).toEqual({ bool: { must: [compile('ship:*')], boost: 2 } });
    expect(compile('profession:koopman^3')).toEqual({ bool: { must: [compile('profession:koopman')], boost: 3 } });
    expect(compile('place:Batavia^3')).toEqual({ bool: { must: [compile('place:Batavia')], boost: 3 } });
  });

  it('finds nothing, without failing, for what the page says can’t be searched', () => {
    const nowhere = { match: { query: 'ner:', analyzer: 'keyword' } };
    expect(compile('batavia NOT IN concept')).toEqual(inText({
      all_of: { intervals: [{ match: { query: 'batavia', max_gaps: 0, ordered: true } }], filter: { not_overlapping: nowhere } },
    }));
    expect(compile('batavia NOT IN polity:*')).toEqual(compile('batavia NOT IN concept'));
  });

  it('finds nothing for an event that is no event type or category', () => {
    expect(compile('event:feest')).toEqual({ match_none: {} });
  });
});

describe('the earlier query language', () => {
  it('finds an annotation type and an id in the text', () => {
    expect(compile('type:humanmadeobject')).toEqual(inText({ match: { query: 'ner:HumanMadeObject', analyzer: 'keyword' } }));
    expect(compile('type:payment')).toEqual(inText({ match: { query: 'event:Payment', analyzer: 'keyword' } }));
    expect(compile('placeId:GLOB2_894')).toEqual(inText({ match: { query: 'placeId:GLOB2_894', analyzer: 'keyword' } }));
  });

  it('finds near( … ) as ( … )~N', () => {
    expect(compile('near(paard, zadel, 5)')).toEqual(compile('(paard zadel)~5'));
  });

  it('finds containing( … ) and notcontaining( … ) as a pill and as NOT IN', () => {
    expect(compile('containing(type:place, batavia)')).toEqual(compile('place:batavia'));
    expect(compile('notcontaining(type:place, batavia)')).toEqual(compile('batavia NOT IN place:*'));
  });

  it('finds a term in a metadata field with containing( … )', () => {
    expect(compile('containing(title, missive)')).toEqual({ match_phrase: { title: { query: 'missive' } } });
    expect(compile('notcontaining(title, missive)')).toEqual({ bool: { must_not: [{ match_phrase: { title: { query: 'missive' } } }] } });
    expect(compile('containing(inventoryNumber, 1053)')).toEqual(compile('inventory:1053'));
  });

  it('searches no field of the index that is not a metadata field of the registry', () => {
    expect(compile('containing(annotatedText, missive)')).toEqual({ match_none: {} });
    expect(compile('containing(secret, missive)')).toEqual({ match_none: {} });
  });
});
