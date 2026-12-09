import { describe, expect, it } from 'vitest';
import { isWrittenByName, toLanguageCode, toLanguageName } from './languages';

describe(toLanguageName.name, () => {
  it('names a language of the index in English', () => {
    expect(toLanguageName('nld')).toBe('Dutch');
    expect(toLanguageName('msa')).toBe('Malay');
    expect(toLanguageName('lzh')).toBe('Literary Chinese');
  });

  it('names what is no language of its own, and shows a code without a name as it is', () => {
    expect(toLanguageName('art')).toBe('Artificial language');
    expect(toLanguageName('xxx')).toBe('xxx');
    expect(toLanguageName('not a code')).toBe('not a code');
  });
});

describe(toLanguageCode.name, () => {
  it('reads a language by its name or its code, whatever its capitals', () => {
    expect(toLanguageCode('French')).toBe('fra');
    expect(toLanguageCode('  dutch ')).toBe('nld');
    expect(toLanguageCode('FRA')).toBe('fra');
    expect(toLanguageCode('Literary Chinese')).toBe('lzh');
  });

  it('takes what it does not know as a code: a language that the index gets later is found by it', () => {
    expect(toLanguageCode('jav')).toBe('jav');
  });
});

describe(isWrittenByName.name, () => {
  it('says whether the name of a language leads back to its code', () => {
    expect(isWrittenByName('nld')).toBe(true);
    // Javanese has a name, but is not among the languages that are read by name
    expect(isWrittenByName('jav')).toBe(false);
  });
});
