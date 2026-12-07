import type { LinkedArtNode } from '@globalise/common';
import { describe, expect, it } from 'vitest';
import { findTranslation } from './findTranslation';

const translation = 'http://vocab.getty.edu/aat/300027389';

const canvas0 = 'https://id.globalise.nl/hdl:20.500.14722/canvas:NL-HaNA_1.04.02_0_0';
const canvas1 = 'https://id.globalise.nl/hdl:20.500.14722/canvas:NL-HaNA_1.04.02_0_1';
const canvas2 = 'https://id.globalise.nl/hdl:20.500.14722/canvas:NL-HaNA_1.04.02_0_2';

const transcribed = text('foo', 'bar');
const translated = text(translation, 'baz');

const document: LinkedArtNode = {
  type: 'foo',
  part: [
    page(canvas0, [transcribed, translated]),
    page(canvas1, [transcribed]),
  ],
};

describe(findTranslation.name, () => {
  it('finds the translation of the page showing the canvas', () => {
    expect(findTranslation(document, canvas0)).toBe('baz');
  });

  it('finds nothing when the page has no translation', () => {
    expect(findTranslation(document, canvas1)).toBeUndefined();
  });

  it('finds nothing when no page shows the canvas', () => {
    expect(findTranslation(document, canvas2)).toBeUndefined();
  });

  it('does not match an image label in place of a canvas id', () => {
    const oldHostCanvas = canvas0.replace(
      'https://id.globalise.nl/',
      'https://data.globalise.huygens.knaw.nl/',
    );
    expect(findTranslation(document, oldHostCanvas)).toBeUndefined();
  });
});

function page(canvasId: string, texts: LinkedArtNode[]): LinkedArtNode {
  const image = { type: 'DigitalObject', _label: canvasId.split(':').at(-1) };
  const canvas = { type: 'Canvas', id: canvasId };
  return {
    type: 'foo',
    shows: { type: 'foo', digitally_shown_by: [image, canvas] },
    carries: { type: 'foo', referred_to_by: texts },
  };
}

function text(typeId: string, content: string): LinkedArtNode {
  const classifiedAs = [{ type: 'foo', id: typeId }];
  return { type: 'foo', classified_as: classifiedAs, content };
}
