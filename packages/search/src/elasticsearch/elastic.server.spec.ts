import { describe, expect, it } from 'vitest';
import { z } from 'zod';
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

  it('takes a wildcard with letters, anywhere in the query', () => {
    expect(isValid({ query: word('wildcard', '*javaans*') })).toBe(true);
    expect(isValid({ query: word('prefix-wildcard', 'slav') })).toBe(true);
    // A star that is a character of the word
    expect(isValid({ query: word('wildcard', '\\**') })).toBe(true);
    expect(isValid({ query: { type: 'field', field: 'settlement', clause: word('prefix-wildcard', 'java'), span } })).toBe(true);
  });

  it('takes "any …", which is no wildcard on the words of the text', () => {
    expect(isValid({ query: { type: 'any', field: 'ship', span } })).toBe(true);
  });

  it('refuses a wildcard without letters, which the search bar refuses too: a request can be written by hand', () => {
    expect(isValid({ query: word('wildcard', '*') })).toBe(false);
    expect(isValid({ query: word('wildcard', '?*?') })).toBe(false);
    expect(isValid({ query: word('prefix-wildcard', '') })).toBe(false);
    expect(isValid({ query: word('wildcard', undefined) })).toBe(false);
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
