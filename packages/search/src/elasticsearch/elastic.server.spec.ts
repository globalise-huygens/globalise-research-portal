import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { getQuery } from '@knaw-huc/searchfield';
import { fieldRegistry } from '../fields/fieldRegistry';
import { GlobaliseSearchStateSchema, validateFacets } from './elastic.server';

const schema = GlobaliseSearchStateSchema.extend({ index: z.literal('documents') }).superRefine(validateFacets);
const isValid = (request: object) => schema.safeParse({ index: 'documents', ...request }).success;

describe(validateFacets.name, () => {
  it('takes a range of years, and the facets of the index', () => {
    expect(isValid({ facets: { date: ['1700:1710'], ead: ['a', 'b'] } })).toBe(true);
  });

  it('refuses a range that is no range of years, which would be no date for Elasticsearch', () => {
    expect(isValid({ facets: { date: ['1700:99999'] } })).toBe(false);
    expect(isValid({ facets: { date: ['1700'] } })).toBe(false);
    expect(isValid({ facets: { date: ['1700:1710', '1720:1730'] } })).toBe(false);
  });

  it('refuses a facet that the index does not have', () => {
    expect(isValid({ facets: { secret: ['a'] } })).toBe(false);
  });
});

describe('the query of a request', () => {
  const span = { from: 0, to: 1 };
  const word = (type: string, value: unknown) => ({ type, value, span });

  // The query of the search bar for a text, as the page sends it
  const typed = (text: string) => {
    const { query, diagnostics } = getQuery(text, { fields: fieldRegistry });
    return { query, errors: diagnostics.filter(({ severity }) => severity === 'error').map(({ message }) => message) };
  };

  it('takes a wildcard with letters, anywhere in the query', () => {
    expect(isValid({ query: word('wildcard', '*javaans*') })).toBe(true);
    expect(isValid({ query: word('prefix-wildcard', 'slav') })).toBe(true);
    expect(isValid({ query: { type: 'field', field: 'settlement', clause: word('prefix-wildcard', 'java'), span } })).toBe(true);
  });

  it.each([
    'slav*', '*javaans*', 'j?cob', '*peldoorn', 'settlement:java*', 'ship:*', '"*"', '/pa+rd/', '/Bata.ia/', '/\\d+/',
    // A sign says something of the words to find, in a wildcard and in a regular expression
    '*-*', '/.*-.*/', '/=/', '/-+/', '/.*„.*/', 'peper /-/ nagelen',
    // A star or a question mark that is a character of the word: the words that start with one
    '\\**', '\\?*', '\\*',
    '(place:Batavia event:Payment)~5 year:1680-1690', 'peper NOT IN place:*',
    // As deep and as long as a query gets
    `${'('.repeat(25)}peper OR nagelen${')'.repeat(25)}`, `person:(${'(a OR b) '.repeat(40)})`, Array.from({ length: 300 }, (_, at) => `woord${at}`).join(' '),
  ])('takes what the search bar takes: %s', (text) => {
    const { query, errors } = typed(text);

    expect(errors).toEqual([]);
    expect(isValid({ query })).toBe(true);
  });

  it.each(['*', '??', '*?*', '/.*/', '/.+/', '/.?/', '/..*/', '/.{0,}/', '/.{1,}/'])('refuses what the search bar refuses, written by hand: %s', (text) => {
    expect(typed(text).errors).toHaveLength(1);
    const pattern = text.startsWith('/') ? word('regex', text.slice(1, -1)) : word('wildcard', text);

    expect(isValid({ query: pattern })).toBe(false);
  });

  it('takes "any …", which is no wildcard on the words of the text', () => {
    expect(isValid({ query: { type: 'any', field: 'ship', span } })).toBe(true);
  });

  it('refuses a wildcard without letters, which the search bar refuses too: a request can be written by hand', () => {
    expect(isValid({ query: word('wildcard', '*') })).toBe(false);
    expect(isValid({ query: word('wildcard', '?*?') })).toBe(false);
    expect(isValid({ query: word('prefix-wildcard', '') })).toBe(false);
    expect(isValid({ query: word('wildcard', undefined) })).toBe(false);
    expect(isValid({ query: word('regex', '.*') })).toBe(false);
    expect(isValid({ query: word('regex', 5) })).toBe(false);
  });

  const nested = (inside: object, depth: number) => Array.from({ length: depth })
    .reduce<object>((clause) => ({ type: 'not', clause, span }), inside);

  it('takes a query that is nested as deep as brackets in brackets go', () => {
    expect(isValid({ query: nested(word('term', 'peper'), 50) })).toBe(true);
    expect(isValid({ query: nested(word('wildcard', '*'), 50) })).toBe(false);
  });

  it.each([300, 4000, 8000, 100_000])('refuses a query of %d levels, which what reads it after this could not get through', (depth) => {
    expect(isValid({ query: nested(word('term', 'peper'), depth) })).toBe(false);
  });

  it('refuses a query that is too long without reading it', () => {
    expect(isValid({ query: word('term', 'p'.repeat(200_001)) })).toBe(false);
  });

  it('refuses it wherever it is in the query', () => {
    const inside = (query: object) => ({ type: 'and', clauses: [word('term', 'peper'), { type: 'not', clause: query, span }], span });

    expect(isValid({ query: inside(word('wildcard', '*')) })).toBe(false);
    expect(isValid({ query: inside({ type: 'field', field: 'title', clause: word('wildcard', '**'), span }) })).toBe(false);
    expect(isValid({ query: inside({ type: 'proximity', distance: 5, clauses: [word('term', 'peper'), word('prefix-wildcard', '')], span }) })).toBe(false);
  });
});

describe('the spelling variants of a request', () => {
  it('takes the variants of the words of a query', () => {
    expect(isValid({ queryExpansions: { paard: ['paerd', 'peerd'] } })).toBe(true);
  });

  it('refuses more variants than a query ever has', () => {
    expect(isValid({ queryExpansions: { paard: Array.from({ length: 201 }, (_, index) => `paard${index}`) } })).toBe(false);
    expect(isValid({ queryExpansions: { paard: ['p'.repeat(201)] } })).toBe(false);
    expect(isValid({ queryExpansions: Object.fromEntries(Array.from({ length: 51 }, (_, index) => [`woord${index}`, []])) })).toBe(false);
  });
});
