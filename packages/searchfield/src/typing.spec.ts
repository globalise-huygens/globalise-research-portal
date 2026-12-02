import { describe, expect, it } from 'vitest';
import { getTyping, getWordsAfterValue } from './typing';
import type { QueryField } from './lucene/ast/types';

const fields: QueryField[] = [
  { name: 'person', kind: 'object' },
  { name: 'profession', aliases: ['occupation'], kind: 'property' },
  { name: 'event', kind: 'category' },
];

// What is typed, with the part of the text it covers between square brackets
function typing(before: string) {
  const found = getTyping(before, fields);
  if (!found) {return null;}
  const { from, to, ...rest } = found;
  return { ...rest, covers: before.slice(from, to) };
}

describe(getTyping.name, () => {
  it('reads a word that is being typed', () => {
    expect(typing('swaard')).toEqual({ kind: 'words', text: 'swaard', covers: 'swaard' });
    expect(typing('peper AND swaard')).toEqual({ kind: 'words', text: 'swaard', covers: 'swaard' });
    expect(typing('(peper OR swaa')).toEqual({ kind: 'words', text: 'swaa', covers: 'swaa' });
  });

  it('keeps words together, for a name with spaces', () => {
    expect(typing('hendrick swaa')).toEqual({ kind: 'words', text: 'hendrick swaa', covers: 'hendrick swaa' });
    expect(typing('"prins eugenius" jan pietersz co')).toEqual({ kind: 'words', text: 'jan pietersz co', covers: 'jan pietersz co' });
    expect(typing('hendrick ')).toEqual({ kind: 'words', text: 'hendrick ', covers: 'hendrick ' });
  });

  it('keeps at most five words together', () => {
    expect(typing('een twee drie vier vijf zes')?.text).toBe('twee drie vier vijf zes');
  });

  it('reads accented letters as letters', () => {
    expect(typing('perzië')).toEqual({ kind: 'words', text: 'perzië', covers: 'perzië' });
    expect(typing('são tomé')?.text).toBe('são tomé');
  });

  it('starts again after a pill', () => {
    expect(typing('@{person|1|Jan%20Coen} bat')).toEqual({ kind: 'words', text: 'bat', covers: 'bat' });
  });

  it('reads the value after a field, by the name of the field in the list', () => {
    expect(typing('person:swaa')).toEqual({ kind: 'value', field: 'person', text: 'swaa', covers: 'person:swaa' });
    expect(typing('peper occupation:koop')).toEqual({ kind: 'value', field: 'profession', text: 'koop', covers: 'occupation:koop' });
    expect(typing('(Person:hendrick swaa')).toEqual({ kind: 'value', field: 'person', text: 'hendrick swaa', covers: 'Person:hendrick swaa' });
  });

  it('reads an empty value, and a value in an open quote', () => {
    expect(typing('event:')).toEqual({ kind: 'value', field: 'event', text: '', covers: 'event:' });
    expect(typing('person:"hendrick swaa')).toEqual({ kind: 'value', field: 'person', text: 'hendrick swaa', covers: 'person:"hendrick swaa' });
  });

  it('has nothing after a closed quote, two spaces, or in a word that is no name', () => {
    expect(typing('person:"hendrick swaardecroon"')).toBeNull();
    expect(typing('"prins eugenius"')).toBeNull();
    expect(typing('hendrick  ')).toBeNull();
    expect(typing('slav*')).toBeNull();
    expect(typing('timmerman~')).toBeNull();
    expect(typing('')).toBeNull();
    expect(typing('peper ')).toEqual({ kind: 'words', text: 'peper ', covers: 'peper ' });
  });

  it('takes a name before a colon that is no field for no field', () => {
    expect(typing('Comp:s')).toBeNull();
  });

  it('does not take an operator for a word of a name', () => {
    expect(typing('jan NOT piet')).toEqual({ kind: 'words', text: 'piet', covers: 'piet' });
    expect(typing('person:jan OR piet')).toEqual({ kind: 'words', text: 'piet', covers: 'piet' });
  });
});

describe(getWordsAfterValue.name, () => {
  it('gives the words after the first word of a value', () => {
    const value = getTyping('person:jan pietersz co', fields)!;
    const words = getWordsAfterValue(value)!;

    expect(words).toMatchObject({ kind: 'words', text: 'pietersz co' });
    expect('person:jan pietersz co'.slice(words.from, words.to)).toBe('pietersz co');
  });

  it('has none for a value of one word, or for words', () => {
    expect(getWordsAfterValue(getTyping('person:jan', fields)!)).toBeNull();
    expect(getWordsAfterValue(getTyping('person:jan ', fields)!)).toBeNull();
    expect(getWordsAfterValue(getTyping('jan pietersz', fields)!)).toBeNull();
  });
});
