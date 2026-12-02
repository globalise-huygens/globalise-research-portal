import { describe, expect, it } from 'vitest';
import { parser } from './lucene/parser';
import { findImplicitOperators } from './implicitOperators';

// The query with each implicit operator written out in square brackets, where the bar shows it
function withOperators(source: string, defaultOperator: 'and' | 'or' = 'and'): string {
  return findImplicitOperators(parser.parse(source), defaultOperator)
    .reduceRight((text, { at, word }) => `${text.slice(0, at)}[${word}] ${text.slice(at)}`, source);
}

describe(findImplicitOperators.name, () => {
  it('finds the default operator between terms that follow each other', () => {
    expect(withOperators('peper nagelen "prins eugenius"')).toBe('peper [and] nagelen [and] "prins eugenius"');
    expect(withOperators('peper nagelen', 'or')).toBe('peper [or] nagelen');
  });

  it('finds none in a single term, or where an operator is written', () => {
    expect(withOperators('peper')).toBe('peper');
    expect(withOperators('')).toBe('');
    expect(withOperators('peper AND nagelen OR foelie')).toBe('peper AND nagelen OR foelie');
    expect(withOperators('batavia NOT IN place:*')).toBe('batavia NOT IN place:*');
  });

  it('finds one before NOT, and around a written operator', () => {
    expect(withOperators('peper NOT nagelen')).toBe('peper [and] NOT nagelen');
    expect(withOperators('peper nagelen OR foelie kaneel')).toBe('peper [and] nagelen OR foelie [and] kaneel');
  });

  it('finds "near" inside a proximity group, and the default operator in other brackets', () => {
    expect(withOperators('(peper nagelen)~5')).toBe('(peper [near] nagelen)~5');
    expect(withOperators('(peper nagelen) foelie')).toBe('(peper [and] nagelen) [and] foelie');
    expect(withOperators('(slaa* OR slav* place:*javaans*)~5 peper'))
      .toBe('(slaa* OR slav* [near] place:*javaans*)~5 [and] peper');
  });

  it('shows how a field is split from the words after it', () => {
    expect(withOperators('person:jan pietersz')).toBe('person:jan [and] pietersz');
    expect(withOperators('person:"jan pietersz" translation:(pepper cloves)'))
      .toBe('person:"jan pietersz" [and] translation:(pepper [and] cloves)');
  });

  it('finds one next to a picked suggestion', () => {
    expect(withOperators('peper @{person|1|Jan} nagelen')).toBe('peper [and] @{person|1|Jan} [and] nagelen');
  });

  it('stands after what the parser skips: a loose comma, quote or slash', () => {
    expect(withOperators('peper, nagelen')).toBe('peper, [and] nagelen');
    expect(withOperators('a /b c')).toBe('a /[and] b [and] c');
  });

  it('has none between the arguments of a function, and reads a query that is not finished', () => {
    expect(withOperators('near(peper, nagelen, 5)')).toBe('near(peper, nagelen, 5)');
    expect(withOperators('(peper nagelen')).toBe('(peper [and] nagelen');
    expect(withOperators('peper ')).toBe('peper ');
  });
});
