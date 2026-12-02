import { describe, expect, it } from 'vitest';
import { getQuery, printQuery } from '@knaw-huc/searchfield';
import { fieldRegistry } from './fieldRegistry';
import type { TreeQuery } from '@knaw-huc/searchfield';

// The query language of task 2 (TASKS.md), parsed with the fields of the registry

const parse = (source: string) => getQuery(source, { fields: fieldRegistry });

const withoutSpans = (query: TreeQuery | null): unknown =>
  JSON.parse(JSON.stringify(query, (key: string, value: unknown) => (key === 'span' || key === 'raw' ? undefined : value))) as unknown;

const structure = (source: string) => withoutSpans(parse(source).query);

const diagnostics = (source: string) => parse(source).diagnostics.map(({ from, to, severity, message }) =>
  ({ text: source.slice(from, to), severity, message }));

const term = (value: string) => ({ type: 'term', value });
const field = (name: string, clause: object) => ({ type: 'field', field: name, clause });
const any = (name: string) => ({ type: 'any', field: name });

const table: [string, unknown][] = [
  ['peper', term('peper')],
  ['"prins eugenius"', { type: 'phrase', value: 'prins eugenius' }],
  ['peper nagelen', { type: 'and', clauses: [term('peper'), term('nagelen')] }],
  ['peper OR nagelen', { type: 'or', clauses: [term('peper'), term('nagelen')] }],
  ['peper NOT nagelen', { type: 'and', clauses: [term('peper'), { type: 'not', clause: term('nagelen') }] }],
  ['(peper OR nagelen) AND Banda', {
    type: 'and', clauses: [{ type: 'or', clauses: [term('peper'), term('nagelen')] }, term('Banda')],
  }],
  ['slav*', { type: 'prefix-wildcard', value: 'slav' }],
  ['*javaans*', { type: 'wildcard', value: '*javaans*' }],
  ['j?cob', { type: 'wildcard', value: 'j?cob' }],
  ['timmerman~1', { type: 'fuzzy', value: 'timmerman', distance: 1 }],
  ['"slaven Batavia"~5', { type: 'phrase', value: 'slaven Batavia', proximity: 5 }],
  ['person:adriaan', field('person', term('adriaan'))],
  ['person:"Hendrick Swaardecroon"', field('person', { type: 'phrase', value: 'Hendrick Swaardecroon' })],
  ['title:missive', field('title', term('missive'))],
  ['ship:*', any('ship')],
  ['event:Payment', field('event', term('Payment'))],
  ['event:"Movement & transport"', field('event', { type: 'phrase', value: 'Movement & transport' })],
  ['@{person|Person_100901|Hendrick%20Swaardecroon}', {
    type: 'entity', entityType: 'person', id: 'Person_100901', label: 'Hendrick Swaardecroon', field: 'person',
  }],
  ['year:1680', { type: 'year', field: 'year', from: 1680, to: 1680 }],
  ['year:1680-1690', { type: 'year', field: 'year', from: 1680, to: 1690 }],
  ['(place:Batavia event:Payment)~5', {
    type: 'proximity', clauses: [field('place', term('Batavia')), field('event', term('Payment'))], distance: 5,
  }],
  ['(slaa* OR slav* place:*javaans*)~5', {
    type: 'proximity',
    clauses: [
      { type: 'or', clauses: [{ type: 'prefix-wildcard', value: 'slaa' }, { type: 'prefix-wildcard', value: 'slav' }] },
      field('place', { type: 'wildcard', value: '*javaans*' }),
    ],
    distance: 5,
  }],
  ['batavia NOT IN place:*', { type: 'not-in', clause: term('batavia'), container: any('place') }],
  ['batavia NOT IN place', { type: 'not-in', clause: term('batavia'), container: any('place') }],
  ['occupation:koopman', field('profession', term('koopman'))],
  ['ethnicity:Chinees', field('identity', term('Chinees'))],
  ['translation:((pepper cloves)~5) place:Batavia', {
    type: 'and',
    clauses: [
      field('translation', { type: 'proximity', clauses: [term('pepper'), term('cloves')], distance: 5 }),
      field('place', term('Batavia')),
    ],
  }],
  ['translation:*', any('translation')],
];

describe('the queries of task 2', () => {
  it.each(table)('parses %s', (source, expected) => {
    expect(structure(source)).toEqual(expected);
    expect(parse(source).diagnostics).toEqual([]);
  });

  it.each(table.map(([source]) => source))('prints %s back to the same query', (source) => {
    const query = parse(source).query!;
    const printed = printQuery(query);
    expect(structure(printed)).toEqual(withoutSpans(query));
    expect(printQuery(parse(printed).query!)).toBe(printed);
  });

  it('keeps only the first word in a field when the value has no quotes', () => {
    expect(structure('person:jan pietersz')).toEqual({
      type: 'and', clauses: [field('person', term('jan')), term('pietersz')],
    });
  });

  it('finds fields by any of their names, regardless of case', () => {
    expect(structure('Occupation:koopman')).toEqual(field('profession', term('koopman')));
    expect(structure('@{Group|org_1|VOC}')).toMatchObject({ type: 'entity', field: 'organisation' });
  });

  it('keeps the fields of the earlier query language', () => {
    expect(structure('inventoryNumber:10962 group:VOC')).toEqual({
      type: 'and', clauses: [field('inventory', term('10962')), field('organisation', term('VOC'))],
    });
    expect(structure('type:place placeId:GLOB2_1574')).toEqual({
      type: 'and', clauses: [field('type', term('place')), field('placeId', term('GLOB2_1574'))],
    });
    expect(parse('containing(type:person, adriaan) near(paard, zadel, 5)').diagnostics).toEqual([]);
  });
});

describe('diagnostics', () => {
  it.each([
    ['(peper OR nagelen', '(', 'This bracket is not closed.'],
    ['"prins eugenius', '"', 'This quote is not closed.'],
    ['(peper NOT nagelen Banda)~5', 'NOT nagelen', 'NOT can’t be used inside ( … )~N. Put it outside the brackets: (a b)~5 NOT c.'],
    ['(peper)~5', '(peper)~5', 'Put at least two terms in ( … )~N to search for them near each other.'],
    ['translation:(pepper place:Batavia)', 'place:Batavia', '“place:” can’t be used inside translation:( … ), because the translation isn’t annotated.'],
    ['translation:(ship:*)', 'ship:*', '“ship:” can’t be used inside translation:( … ), because the translation isn’t annotated.'],
    ['translation:(@{person|Person_1|Coen})', '@{person|Person_1|Coen}', '“@{person|Person_1|Coen}” can’t be used inside translation:( … ), because the translation isn’t annotated.'],
    ['translation:(batavia NOT IN place)', 'batavia NOT IN place', 'NOT IN can’t be used inside translation:( … ), because the translation isn’t annotated.'],
    ['(title:missive peper)~5', 'title:', '“title:” is not marked in the text, so it can’t be inside ( … )~N.'],
    ['(translation:pepper peper)~5', 'translation:pepper', 'translation:( … ) is another text, so it can’t be inside ( … )~N. Put the ~N inside it: translation:((pepper cloves)~5).'],
    ['batavia NOT IN peper', 'peper', 'Put a field after NOT IN, as in batavia NOT IN place:*.'],
    ['batavia NOT IN title:missive', 'title:missive', '“title:” is not marked in the text, so it can’t follow NOT IN.'],
    ['(batavia schip) NOT IN place', 'batavia schip', 'Put a word, a phrase or a pill before NOT IN, as in batavia NOT IN place:*.'],
    ['doctype:letter NOT IN place', 'doctype:', '“doctype:” is not marked in the text, so it can’t be before NOT IN.'],
    ['(person:coen OR year:*) NOT IN place', 'year:', '“year:” is not marked in the text, so it can’t be before NOT IN.'],
    ['year:zeventien', 'zeventien', '“year:” takes a year or a range of years, as in year:1680 or year:1680-1690.'],
    ['year:1690-1680', '1690-1680', 'Put the earlier year first, as in year:1680-1690.'],
  ])('%s', (source, text, message) => {
    expect(diagnostics(source)).toEqual([{ text, severity: 'error', message }]);
  });

  it('searches an unknown field as text, with a notice', () => {
    expect(diagnostics('foo:bar')).toEqual([
      { text: 'foo', severity: 'warning', message: '“foo:” is not a field; searched as text.' },
    ]);
    expect(structure('foo:bar')).toEqual(term('foo:bar'));
    expect(structure('Comp:s peper')).toEqual({ type: 'and', clauses: [term('Comp:s'), term('peper')] });
  });

  it('has no text regions: header: is an unknown field', () => {
    expect(diagnostics('header:missive')).toEqual([
      { text: 'header', severity: 'warning', message: '“header:” is not a field; searched as text.' },
    ]);
  });

  it('allows words, phrases, wildcards and OR inside translation:( … )', () => {
    expect(parse('translation:(("black pepper" OR clove*) NOT nutmeg~1)').diagnostics).toEqual([]);
  });
});
