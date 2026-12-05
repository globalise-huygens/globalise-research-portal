import { describe, expect, it } from 'vitest';
import { hitEnd, hitStart } from '../indices/documents/snippets';
import { toTranslationSnippet } from './toTranslationSnippet';

describe(toTranslationSnippet.name, () => {
  const hit = (word: string) => `${hitStart}${word}${hitEnd}`;

  it('gives the text without the marks of the index, as a snippet of the translation', () => {
    const snippet = toTranslationSnippet(`the ships brought ${hit('pepper')} and some ${hit('cloves')} from Banda`);

    expect(snippet.text).toBe('the ships brought pepper and some cloves from Banda');
    expect(snippet.isTranslation).toBe(true);
  });

  it('gives the places of the hits', () => {
    expect(toTranslationSnippet(`${hit('pepper')} and some ${hit('cloves')}`).hits).toEqual([{ start: 0, end: 6 }, { start: 16, end: 22 }]);
  });

  it('has no hits for a text without them', () => {
    expect(toTranslationSnippet('from Banda [sic]')).toEqual({ text: 'from Banda [sic]', hits: [], isTranslation: true });
  });
});
