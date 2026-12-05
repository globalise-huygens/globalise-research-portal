import { describe, expect, it } from 'vitest';
import getQuery from '../../getQuery';
import type { QueryField, TreeQuery } from './types';

const fields: QueryField[] = [
  { name: 'place', kind: 'object' },
  { name: 'title', kind: 'metadata' },
];

// The query tree without the places in the source, to compare structure
function parse(source: string, options: Parameters<typeof getQuery>[1] = { fields }): unknown {
  return withoutSpans(getQuery(source, options).query);
}

function diagnostics(source: string, options: Parameters<typeof getQuery>[1] = { fields }) {
  return getQuery(source, options).diagnostics.map(({ from, to, severity, message }) =>
    ({ text: source.slice(from, to), severity, message }));
}

const withoutSpans = (query: TreeQuery | null): unknown =>
  JSON.parse(JSON.stringify(query, (key: string, value: unknown) => (key === 'span' || key === 'raw' ? undefined : value))) as unknown;

describe('words', () => {
  it('reads a number as a word', () => {
    expect(parse('1680')).toEqual({ type: 'term', value: '1680' });
    expect(parse('1680-1690')).toEqual({ type: 'term', value: '1680-1690' });
  });

  it('reads an escaped wildcard as a letter', () => {
    expect(parse('a\\*b')).toEqual({ type: 'term', value: 'a*b' });
    expect(parse('a\\*b*')).toEqual({ type: 'prefix-wildcard', value: 'a*b' });
    expect(parse('a\\*b?')).toEqual({ type: 'wildcard', value: 'a\\*b?' });
  });

  it('keeps the escapes of a regular expression', () => {
    expect(parse('/\\d+\\/x/')).toEqual({ type: 'regex', value: '\\d+/x' });
  });

  it('reads a boost', () => {
    expect(parse('peper^2 "prins eugenius"^1.5')).toEqual({
      type: 'and',
      clauses: [
        { type: 'term', value: 'peper', boost: 2 },
        { type: 'phrase', value: 'prins eugenius', boost: 1.5 },
      ],
    });
  });

  it('reads a fuzzy word without a distance', () => {
    expect(parse('paerd~')).toEqual({ type: 'fuzzy', value: 'paerd' });
  });

  it('joins words with OR when that is the default operator', () => {
    expect(parse('peper nagelen', { fields, defaultOperator: 'or' })).toEqual({
      type: 'or',
      clauses: [{ type: 'term', value: 'peper' }, { type: 'term', value: 'nagelen' }],
    });
  });

  it('flattens AND and OR written out', () => {
    expect(parse('a OR (b OR c)')).toEqual({
      type: 'or',
      clauses: [{ type: 'term', value: 'a' }, { type: 'term', value: 'b' }, { type: 'term', value: 'c' }],
    });
  });
});

describe('NOT IN', () => {
  it('keeps IN a word elsewhere', () => {
    expect(parse('a IN b')).toEqual({
      type: 'and',
      clauses: [{ type: 'term', value: 'a' }, { type: 'term', value: 'IN' }, { type: 'term', value: 'b' }],
    });
    expect(parse('peper NOT INdia')).toEqual({
      type: 'and',
      clauses: [{ type: 'term', value: 'peper' }, { type: 'not', clause: { type: 'term', value: 'INdia' } }],
    });
  });

  it('binds tighter than the space between terms', () => {
    expect(parse('batavia NOT IN place schip')).toEqual({
      type: 'and',
      clauses: [
        { type: 'not-in', clause: { type: 'term', value: 'batavia' }, container: { type: 'any', field: 'place' } },
        { type: 'term', value: 'schip' },
      ],
    });
  });

  it('keeps a boost on the field', () => {
    expect(parse('batavia NOT IN place^2')).toEqual({
      type: 'not-in', clause: { type: 'term', value: 'batavia' }, container: { type: 'any', field: 'place', boost: 2 },
    });
    expect(parse('batavia NOT IN place^2')).toEqual(parse('batavia NOT IN place:*^2'));
  });

  it('takes a field with a value', () => {
    expect(parse('batavia NOT IN place:jacatra')).toEqual({
      type: 'not-in',
      clause: { type: 'term', value: 'batavia' },
      container: { type: 'field', field: 'place', clause: { type: 'term', value: 'jacatra' } },
    });
  });
});

describe('the earlier query language', () => {
  it('reads near(…), containing(…) and notcontaining(…)', () => {
    expect(parse('near(paard, zadel, 5)')).toEqual({
      type: 'near', clauses: [{ type: 'term', value: 'paard' }, { type: 'term', value: 'zadel' }], distance: 5,
    });
    expect(parse('containing(title, missive)')).toEqual({
      type: 'containing', container: { type: 'term', value: 'title' }, clause: { type: 'term', value: 'missive' },
    });
    expect(parse('notcontaining(place:*, batavia)')).toEqual({
      type: 'notcontaining', container: { type: 'any', field: 'place' }, clause: { type: 'term', value: 'batavia' },
    });
  });

  it('reads a picked suggestion', () => {
    expect(parse('@{Place|GLOB2_1574|Batavia%20(stad)}')).toEqual({
      type: 'entity', entityType: 'Place', id: 'GLOB2_1574', label: 'Batavia (stad)', field: 'place',
    });
  });

  it('reports a function with the wrong arguments', () => {
    expect(diagnostics('near(a, b)')).toEqual([{
      text: 'near(a, b)',
      severity: 'error',
      message: 'near( … ) takes at least two terms and a distance, as in near(paard, zadel, 5).',
    }]);
    expect(diagnostics('containing(a)')[0].message).toBe('containing( … ) takes two arguments, as in containing(type:place, batavia).');
  });
});

describe('without a field list', () => {
  const generic = {};

  it('takes every field as written', () => {
    expect(parse('Foo:bar', generic)).toEqual({ type: 'field', field: 'Foo', clause: { type: 'term', value: 'bar' } });
    expect(diagnostics('Foo:bar', generic)).toEqual([]);
  });

  it('reads a bare word after NOT IN as a field', () => {
    expect(parse('batavia NOT IN place', generic)).toEqual({
      type: 'not-in', clause: { type: 'term', value: 'batavia' }, container: { type: 'any', field: 'place' },
    });
  });
});

describe('syntax diagnostics', () => {
  it.each([
    ['(peper nagelen', '(', 'This bracket is not closed.'],
    ['peper)', ')', 'This bracket has no opening bracket.'],
    ['peper "prins eugenius', '"', 'This quote is not closed.'],
    ['peper AND', 'AND', 'Put a term after AND.'],
    ['OR peper', 'OR', 'Put a term before OR.'],
    ['place:', 'place:', 'Put a value after “place:”, as in place:Batavia.'],
    ['peper^', '^', '“^” can’t be read here.'],
    ['(a b)~', '~', 'Say how many words apart, as in ( … )~5.'],
    ['slav*~1', '~1', 'A word with a wildcard can’t also be fuzzy (~).'],
    ['(place:)', 'place:', 'Put a value after “place:”, as in place:Batavia.'],
    ['(peper AND)', 'AND', 'Put a term after AND.'],
    ['peper *', '*', 'Add letters to the wildcard, as in slav*.'],
    ['peper /.*/', '/.*/', 'Add letters to the regular expression, as in /pa+rd/.'],
    ['/.+/', '/.+/', 'Add letters to the regular expression, as in /pa+rd/.'],
    ['/.{0,}/', '/.{0,}/', 'Add letters to the regular expression, as in /pa+rd/.'],
    ['near(a, b, 5^2)', 'near(a, b, 5^2)', 'near( … ) takes at least two terms and a distance, as in near(paard, zadel, 5).'],
    ['peper ()', '()', 'Put a term between the brackets.'],
    ['place:()', '()', 'Put a term between the brackets.'],
    ['near(a b, c, 5)', 'b', 'The terms of near( … ) are separated by commas. Put a comma before “b”, or brackets around terms that belong together.'],
    ['near(a NOT b, c, 5)', 'NOT', 'The terms of near( … ) are separated by commas. Put a comma before “NOT”, or brackets around terms that belong together.'],
    ['near(a,, b, 5)', ',', 'near( … ) is missing a term after “,”.'],
    ['near(, a, 5)', ',', 'near( … ) is missing a term before this comma.'],
  ])('%s', (source, text, message) => {
    expect(diagnostics(source)).toEqual([{ text, severity: 'error', message }]);
  });

  it('reports a mistake inside ( … )~N once', () => {
    expect(diagnostics('(* peper)~5')).toEqual([
      { text: '(* peper)~5', severity: 'error', message: 'Put at least two terms in ( … )~N to search for them near each other.' },
      { text: '*', severity: 'error', message: 'Add letters to the wildcard, as in slav*.' },
    ]);
  });

  it('takes a regular expression with anything in it but "any character": a letter, a digit, a sign', () => {
    for (const source of ['/pa+rd/', '/Bata.ia/', '/\\d+/', '/.*-.*/', '/=/', '/-+/', '/[a-z]+/']) {
      expect(diagnostics(source), source).toEqual([]);
      expect(parse(source), source).toMatchObject({ type: 'regex' });
    }
  });

  it('ignores a comma between words, with a notice', () => {
    expect(diagnostics('Batavia, 1680')).toEqual([
      { text: ',', severity: 'warning', message: 'This comma is ignored; the words around it are searched.' },
    ]);
    expect(parse('Batavia, 1680')).toEqual(parse('Batavia 1680'));
    expect(parse('(peper, nagelen)~5')).toEqual(parse('(peper nagelen)~5'));
  });

  it('ignores a single slash, with a notice', () => {
    const message = 'This / is ignored. For a regular expression, put a second / after it, as in /pa+rd/. To search for a /, write \\/.';
    expect(diagnostics('and/or')).toEqual([{ text: '/', severity: 'warning', message }]);
    expect(parse('and/or')).toEqual(parse('and or'));
    expect(diagnostics('/pa+rd')).toEqual([{ text: '/', severity: 'warning', message }]);
    expect(diagnostics('/pa+rd/')).toEqual([]);
  });

  it('searches what can be read', () => {
    expect(parse('(peper nagelen')).toEqual({
      type: 'and', clauses: [{ type: 'term', value: 'peper' }, { type: 'term', value: 'nagelen' }],
    });
  });
});
