import { describe, expect, it } from 'vitest';
import type { LinkedArtNode } from '@globalise/common';
import { toTranslationSnippet } from './toSnippet';
import { findPageTranslations, locateTranslationSnippets, type PageTranslation } from './pageTranslations';

const translation = { id: 'http://vocab.getty.edu/aat/300027389', type: 'Type', _label: 'Translation' };

// A page as the record of a document has it (document:NL-HaNA_1.04.02_3025_0259-0892)
function page(scanName: string, translated?: string): LinkedArtNode {
  return {
    type: 'PhysicalHumanMadeThing',
    _label: 'Page 11',
    shows: { type: 'VisualItem', digitally_shown_by: [{ type: 'DigitalObject', _label: scanName }] },
    carries: {
      type: 'LinguisticObject',
      _label: 'Textual content of the page',
      referred_to_by: translated === undefined
        ? []
        : [{ type: 'LinguisticObject', _label: `Translation of ${scanName}`, classified_as: [translation], content: translated }],
    },
  };
}

const record: LinkedArtNode = {
  type: 'HumanMadeObject',
  part: [
    page('NL-HaNA_1.04.02_3025_0269', '12 October 1759. Forenoon meeting of the Council of Policy.\nYesterday evening the barque arrived.'),
    page('NL-HaNA_1.04.02_3025_0270'),
    page('NL-HaNA_1.04.02_3025_0271', 'The ships brought pepper and some cloves from Banda.'),
    // A part that is no page of the document
    { type: 'PhysicalHumanMadeThing', _label: 'A letter inside it' },
  ],
};

describe(findPageTranslations.name, () => {
  it('gives the translation of every page that has one, with the number of its scan', () => {
    expect(findPageTranslations(record)).toEqual([
      { scan: '269', text: '12 October 1759. Forenoon meeting of the Council of Policy.\nYesterday evening the barque arrived.' },
      { scan: '271', text: 'The ships brought pepper and some cloves from Banda.' },
    ]);
  });

  it('has none for a document without pages', () => {
    expect(findPageTranslations({ type: 'HumanMadeObject' })).toEqual([]);
  });
});

describe(locateTranslationSnippets.name, () => {
  const pages = findPageTranslations(record);
  const snippet = (text: string) => toTranslationSnippet(text);

  it('finds the scan of the page that has the text of a snippet', () => {
    expect(locateTranslationSnippets([snippet('brought pepper and some cloves')], pages)).toEqual(['271']);
  });

  it('reads the end of a line as a space', () => {
    expect(locateTranslationSnippets([snippet('Council of Policy. Yesterday evening')], pages)).toEqual(['269']);
  });

  it('finds a text that is on more pages on the page after that of the snippet before', () => {
    const twice: PageTranslation[] = [{ scan: '10', text: 'pepper from Banda' }, { scan: '11', text: 'cloves' }, { scan: '12', text: 'pepper from Banda' }];

    expect(locateTranslationSnippets([snippet('cloves'), snippet('pepper from Banda')], twice)).toEqual(['11', '12']);
  });

  it('has no scan for a text that is on no page, and goes on with the next', () => {
    expect(locateTranslationSnippets([snippet('nutmeg'), snippet('some cloves')], pages)).toEqual([undefined, '271']);
  });
});
