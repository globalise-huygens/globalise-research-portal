import { describe, expect, it } from 'vitest';
import { hitEnd, hitStart } from '../indices/documents/snippets';
import { toSnippet, toTranslationSnippet } from './toSnippet';

describe(toSnippet.name, () => {
  const annotatedText = 'te [Batavia](type%3APlace&placeId%3AGLOB2_894) [betaelt](_hit_term=type%3APayment&type%3APayment).';

  it('gives the text without the marks of the index', () => {
    expect(toSnippet(annotatedText).text).toBe('te Batavia betaelt.');
  });

  it('gives the places of the hits, and not those of the other annotations', () => {
    expect(toSnippet(annotatedText).hits).toEqual([{ start: 11, end: 18 }]);
  });

  it('finds a hit that is a plain word', () => {
    expect(toSnippet('een [paerd](_hit_term=paerd)').hits).toEqual([{ start: 4, end: 9 }]);
  });

  it('leaves out the hit term, however long it is', () => {
    // As the index writes the hit term of a concept with many concepts below it
    const hitTerm = `annotatedText%3A%28${'personId%3A172d4b4f-95b2-433d-a57a-75fa8806044a+'.repeat(100)}%29`;
    const snippet = toSnippet(`den [Koopman](_hit_term=${hitTerm}&type%3APerson&personId%3A172d4b4f)`);

    expect(snippet).toEqual({ text: 'den Koopman', hits: [{ start: 4, end: 11 }] });
  });

  it('has no hit for brackets that are text', () => {
    expect(toSnippet('[sic](x) [paerd](_hit_term=paerd)').hits).toEqual([{ start: 4, end: 9 }]);
  });
});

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
