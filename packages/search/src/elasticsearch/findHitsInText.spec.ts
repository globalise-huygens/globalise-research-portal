import { describe, expect, it } from 'vitest';
import { findHitsInText } from './findHitsInText';

// A document that starts with a header, as the index has it, and as the index gives it with a hit
const annotatedText = '\nVan [Macassar](type%3APlace) onder dato 17 maij 1737. \nSamarang 12 lb peper';
const markedText = 'Van [Macassar](type%3APlace) onder dato 17 maij 1737. \nSamarang 12 lb [peper](_hit_term=peper)';

describe(findHitsInText.name, () => {
  it('gives the text of the document as the index has it, with the white space it starts with', () => {
    expect(findHitsInText(markedText, annotatedText).plainText).toBe('\nVan Macassar onder dato 17 maij 1737. \nSamarang 12 lb peper');
  });

  it('counts the place of a hit from the start of that text', () => {
    const { plainText, hits } = findHitsInText(markedText, annotatedText);

    expect(hits.map(({ start, end }) => plainText.slice(start, end))).toEqual(['peper']);
  });

  it('keeps the place of a hit in a text that starts with a word', () => {
    const { hits } = findHitsInText('12 lb [peper](_hit_term=peper)', '12 lb peper');

    expect(hits).toMatchObject([{ start: 6, end: 11, value: 'peper' }]);
  });

  it('leaves out the annotations that are no hits', () => {
    expect(findHitsInText(markedText, annotatedText).hits).toHaveLength(1);
  });
});
