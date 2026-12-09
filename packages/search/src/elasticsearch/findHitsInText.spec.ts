import { describe, expect, it } from 'vitest';
import { findHitsInPassages, findHitsInText } from './findHitsInText';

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

describe(findHitsInPassages.name, () => {
  const text = '\nVan [Macassar](ner%3APlace) 12 lb peper. \nVan [Samarang](ner%3APlace) 12 lb peper. \nEn 3 lb [nagelen](ner%3AHumanMadeObject)';
  const whole = '[Van](x) [Macassar](ner%3APlace) 12 lb [peper](_hit_term=peper). \nVan [Samarang](ner%3APlace) 12 lb [peper](_hit_term=peper). \nEn 3 lb [nagelen](ner%3AHumanMadeObject)'.replace('[Van](x)', 'Van');
  const passages = [
    'Van [Macassar](ner%3APlace) 12 lb [peper](_hit_term=peper). ',
    '\nVan [Samarang](ner%3APlace) 12 lb [peper](_hit_term=peper). \n',
  ];

  it('gives the hits of the passages at their places in the text of the document, as the whole text does', () => {
    const fromPassages = findHitsInPassages(passages, text);

    expect(fromPassages).toEqual(findHitsInText(whole, text));
    expect(fromPassages.hits.map(({ start, end }) => fromPassages.plainText.slice(start, end))).toEqual(['peper', 'peper']);
  });

  it('places a passage that the text has twice after the passage before it', () => {
    const twice = 'peper en nagelen. \npeper en nagelen. ';
    const passage = '[peper](_hit_term=peper) en nagelen. ';

    expect(findHitsInPassages([passage, passage], twice).hits.map(({ start }) => start)).toEqual([0, 19]);
  });

  it('places a short passage after all of the passage before it, not on a word inside it', () => {
    const lines = 'peper voor den heer. \nden \nnagelen';
    const short = ['peper voor [den](_hit_term=den) heer. ', '\n[den](_hit_term=den) \n'];

    expect(findHitsInPassages(short, lines).hits.map(({ start }) => start)).toEqual([11, 22]);
  });

  it('places a passage where the text has its annotations: on the tagged line, not on an untagged one with the same words', () => {
    const lines = 'Batavia den 3 maij. \n[Batavia](ner%3APlace&placeId%3AGLOB2_894) den 3 maij. ';
    const tagged = ['[Batavia](_hit_term=placeId%3AGLOB2_894&ner%3APlace&placeId%3AGLOB2_894) den 3 maij. '];

    expect(findHitsInPassages(tagged, lines).hits).toMatchObject([{ start: 21, end: 28, value: 'Batavia' }]);
  });

  it('places a passage by its words alone when the text has its annotations nowhere', () => {
    const untagged = ['[Macassar](_hit_term=x&ner%3AShip) 12 lb peper. '];

    expect(findHitsInPassages(untagged, text).hits).toMatchObject([{ start: 5, value: 'Macassar' }]);
  });

  it('has no hits for a passage that the text does not have, and none without passages', () => {
    expect(findHitsInPassages(['[foelie](_hit_term=foelie) uit Banda'], text).hits).toEqual([]);
    expect(findHitsInPassages([], text)).toEqual({ plainText: findHitsInText(whole, text).plainText, hits: [] });
  });
});
