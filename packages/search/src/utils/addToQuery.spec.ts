import { describe, expect, it } from 'vitest';
import { addToQuery } from './addToQuery';

describe(addToQuery.name, () => {
  it('is the part itself when there is no query', () => {
    expect(addToQuery(undefined, 'year:1680-1690')).toBe('year:1680-1690');
    expect(addToQuery('  ', 'year:1680-1690')).toBe('year:1680-1690');
  });

  it('adds the part after the query, which then has to fit as well', () => {
    expect(addToQuery('peper nagelen', 'status:"free person"')).toBe('peper nagelen status:"free person"');
  });

  it('puts alternatives between brackets, so that the part goes with each of them', () => {
    expect(addToQuery('peper OR nagelen', 'year:1680')).toBe('(peper OR nagelen) year:1680');
    expect(addToQuery('(peper OR nagelen) Banda', 'year:1680')).toBe('(peper OR nagelen) Banda year:1680');
  });
});
