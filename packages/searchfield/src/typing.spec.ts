import { describe, expect, it } from 'vitest';
import { endsWithTerm, getTyping, getWordsAfterValue } from './typing';
import type { QueryField } from './lucene/ast/types';

const fields: QueryField[] = [
  { name: 'person', kind: 'object' },
  { name: 'profession', aliases: ['occupation'], kind: 'property' },
  { name: 'event', kind: 'category' },
  { name: 'translation', kind: 'translation' },
];

// What is typed before the cursor, with the part of the text that a pick replaces. The value of a
// field also says whether it is in quotes, which most checks here leave out
function typing(before: string, after = '') {
  const found = getTyping(before, fields, after);
  if (!found) {return null;}
  const { from, to, kind, text, ...rest } = found;
  return { kind, text, ...('field' in rest && { field: rest.field }), covers: (before + after).slice(from, to) };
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

  it('starts again after anything that is no word: a wildcard, a field with a value, a range, a comma', () => {
    const batav = { kind: 'words', text: 'batav', covers: 'batav' };

    expect(typing('ship:* batav')).toEqual(batav);
    expect(typing('slav* batav')).toEqual(batav);
    expect(typing('year:1700-1710 batav')).toEqual(batav);
    expect(typing('"a b"~3 batav')).toEqual(batav);
    expect(typing('Comp:s batav')).toEqual(batav);
    expect(typing('timmerman~1 jan batav')).toEqual({ kind: 'words', text: 'jan batav', covers: 'jan batav' });
    expect(typing('peper,batav')).toEqual(batav);
  });

  it('has nothing inside a phrase that is not closed', () => {
    expect(typing('"generale batav')).toBeNull();
    expect(typing('peper "generale missive van batav')).toBeNull();
    expect(typing('"generale missive" batav')).toEqual({ kind: 'words', text: 'batav', covers: 'batav' });
  });

  it('has nothing in a search in the translation, which has no annotations to suggest', () => {
    expect(typing('translation:(pep')).toBeNull();
    expect(typing('translation:(pepper clo')).toBeNull();
    expect(typing('translation:((pepper cloves)~5 nutm')).toBeNull();
    expect(typing('paard translation:pep')).toBeNull();
    // After its brackets the text of the documents is searched again
    expect(typing('translation:(pepper) batav')).toMatchObject({ kind: 'words', text: 'batav' });
    expect(typing('translation:(pepper) person:adr')).toMatchObject({ kind: 'value', field: 'person', text: 'adr' });
  });

  it('has nothing in the middle of a word', () => {
    expect(typing('swa', 'ard')).toBeNull();
    expect(typing('person:swa', 'ard')).toBeNull();
    expect(typing('swaard', ' peper')).toEqual({ kind: 'words', text: 'swaard', covers: 'swaard' });
    expect(typing('(swaard', ')')).toEqual({ kind: 'words', text: 'swaard', covers: 'swaard' });
  });

  it('replaces a quoted value up to its closing quote, and has nothing in the middle of one', () => {
    expect(typing('person:"hendrick swaa', '"')).toEqual({ kind: 'value', field: 'person', text: 'hendrick swaa', covers: 'person:"hendrick swaa"' });
    expect(typing('person:"hendrick swaa', '" peper')).toMatchObject({ covers: 'person:"hendrick swaa"' });
    expect(typing('person:"hendrick swaa', ' piet"')).toBeNull();
  });

  it('says whether a value is in quotes', () => {
    expect(getTyping('person:"hendrick swaa', fields)).toMatchObject({ quoted: true });
    expect(getTyping('person:hendrick swaa', fields)).toMatchObject({ quoted: false });
  });

  it('reads the field after NOT IN, also before a letter of it is typed', () => {
    expect(typing('batavia NOT IN ')).toEqual({ kind: 'container', text: '', covers: '' });
    expect(typing('batavia NOT IN pla')).toEqual({ kind: 'container', text: 'pla', covers: 'pla' });
    expect(typing('person:adriaan NOT IN pla')).toEqual({ kind: 'container', text: 'pla', covers: 'pla' });
    expect(typing('(batavia NOT IN ', ')~5')).toEqual({ kind: 'container', text: '', covers: '' });
    expect(typing('batavia NOT  IN pla')).toEqual({ kind: 'container', text: 'pla', covers: 'pla' });
  });

  it('reads no field after a NOT IN that follows no term: there it is NOT and the word IN', () => {
    expect(typing(' NOT IN ')).toBeNull();
    expect(typing('peper AND NOT IN pla')?.kind).toBe('words');
    expect(typing('(peper OR ( NOT IN pla')?.kind).toBe('words');
  });

  it('reads no field after NOT IN once it is written, in a phrase, or after words that only look like it', () => {
    expect(typing('batavia NOT IN place ')).toEqual({ kind: 'words', text: 'place ', covers: 'place ' });
    expect(typing('"batavia NOT IN ')).toBeNull();
    expect(typing('batavia NOT INDIA')?.kind).toBe('words');
    expect(typing('batavia NOT IN place:')).toBeNull();
  });
});

describe(getWordsAfterValue.name, () => {
  it('gives the words after the first word of a value', () => {
    const value = getTyping('person:jan pietersz co', fields)!;
    const words = getWordsAfterValue(value)!;

    expect(words).toMatchObject({ kind: 'words', text: 'pietersz co' });
    expect('person:jan pietersz co'.slice(words.from, words.to)).toBe('pietersz co');
  });

  it('has none for a value of one word, for a value in quotes, or for words', () => {
    expect(getWordsAfterValue(getTyping('person:jan', fields)!)).toBeNull();
    expect(getWordsAfterValue(getTyping('person:jan ', fields)!)).toBeNull();
    expect(getWordsAfterValue(getTyping('person:"jan pietersz co', fields)!)).toBeNull();
    expect(getWordsAfterValue(getTyping('jan pietersz', fields)!)).toBeNull();
  });
});

describe(endsWithTerm.name, () => {
  it('is true after a word, a phrase, a pill and a closing bracket', () => {
    expect(endsWithTerm('peper')).toBe(true);
    expect(endsWithTerm('peper "wilde paarden" ')).toBe(true);
    expect(endsWithTerm('(peper zadel)~5')).toBe(true);
    expect(endsWithTerm('place:batavia')).toBe(true);
    expect(endsWithTerm('@{place|place%3AGLOB2_894|Jakarta} ')).toBe(true);
  });

  it('is false at the start, and after an operator, an opening bracket or the name of a field', () => {
    expect(endsWithTerm('')).toBe(false);
    expect(endsWithTerm('  ')).toBe(false);
    expect(endsWithTerm('peper OR ')).toBe(false);
    expect(endsWithTerm('peper NOT IN')).toBe(false);
    expect(endsWithTerm('(peper zadel) (')).toBe(false);
    expect(endsWithTerm('peper place:')).toBe(false);
  });
});
