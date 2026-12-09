import { describe, expect, it } from 'vitest';
import { rewriteWildcards, toWildcardTest } from './wildcards';

describe(rewriteWildcards.name, () => {
  const marked = { any: '<any>', one: '<one>', text: (text: string) => `(${text})` };

  it('rewrites the wildcards and the text between them', () => {
    expect(rewriteWildcards('b*n', marked)).toBe('(b)<any>(n)');
    expect(rewriteWildcards('?anda*', marked)).toBe('<one>(anda)<any>');
    expect(rewriteWildcards('Batavia', marked)).toBe('(Batavia)');
  });

  it('takes a sign after a backslash as that sign, and leaves out a backslash at the end', () => {
    expect(rewriteWildcards('a\\*b\\?', marked)).toBe('(a)(*)(b)(?)');
    expect(rewriteWildcards('a\\\\b', marked)).toBe('(a)(\\)(b)');
    expect(rewriteWildcards('a\\', marked)).toBe('(a)()');
  });
});

describe(toWildcardTest.name, () => {
  it('fits a whole text, whatever its capitals', () => {
    expect(['French', 'fren', 'FRENCH FRIES'].filter(toWildcardTest('Fren*'))).toEqual(['French', 'fren', 'FRENCH FRIES']);
    expect(['French', 'Old French'].filter(toWildcardTest('fren*'))).toEqual(['French']);
    expect(['por', 'por.', 'port'].filter(toWildcardTest('p?r'))).toEqual(['por']);
  });

  it('takes the signs of the text as they are', () => {
    expect(['a.c', 'abc'].filter(toWildcardTest('a.c'))).toEqual(['a.c']);
    expect(['a*c', 'abc'].filter(toWildcardTest('a\\*c'))).toEqual(['a*c']);
  });
});
