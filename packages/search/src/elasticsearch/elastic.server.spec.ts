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
