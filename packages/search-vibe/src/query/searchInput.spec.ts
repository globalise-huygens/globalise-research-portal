import { describe, expect, it } from 'vitest';
import { getQuery } from '@knaw-huc/searchfield';

const parse = (input: string) => getQuery(input).query;

describe('search input', () => {
  it('finds a single term', () => {
    expect(parse('foo')).toMatchObject({ type: 'term', value: 'foo' });
  });

  it('finds all terms by default', () => {
    expect(parse('foo bar')).toMatchObject({
      type: 'and',
      clauses: [{ type: 'term', value: 'foo' }, { type: 'term', value: 'bar' }],
    });
  });

  it('finds either term with OR', () => {
    expect(parse('foo OR bar')).toMatchObject({
      type: 'or',
      clauses: [{ type: 'term', value: 'foo' }, { type: 'term', value: 'bar' }],
    });
  });
});
