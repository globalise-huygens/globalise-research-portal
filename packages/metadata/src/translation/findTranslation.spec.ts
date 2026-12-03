import type { LinkedArtNode } from '@globalise/common';
import { createCanvasId } from '@globalise/common/uri';
import { describe, expect, it } from 'vitest';
import { findTranslation } from './findTranslation';

const translation = 'http://vocab.getty.edu/aat/300027389';

const canvas0 = createCanvasId({ inventory: '0', page: '0' });
const canvas1 = createCanvasId({ inventory: '0', page: '1' });
const canvas2 = createCanvasId({ inventory: '0', page: '2' });

const transcribed = text('foo', 'bar');
const translated = text(translation, 'baz');

const document: LinkedArtNode = {
  type: 'foo',
  part: [
    page('NL-HaNA_1.04.02_0_0', [transcribed, translated]),
    page('NL-HaNA_1.04.02_0_1', [transcribed]),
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
});

function page(scanName: string, texts: LinkedArtNode[]): LinkedArtNode {
  const image = { type: 'foo', _label: scanName };
  return {
    type: 'foo',
    shows: { type: 'foo', digitally_shown_by: image },
    carries: { type: 'foo', referred_to_by: texts },
  };
}

function text(typeId: string, content: string): LinkedArtNode {
  const classifiedAs = [{ type: 'foo', id: typeId }];
  return { type: 'foo', classified_as: classifiedAs, content };
}
