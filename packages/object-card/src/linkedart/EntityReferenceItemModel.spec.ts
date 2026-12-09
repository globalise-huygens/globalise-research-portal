import { describe, expect, it } from 'vitest';
import { getEntityReferenceItem } from './EntityReferenceItemModel.ts';

const canvas = {
  id: 'https://id.globalise.nl/hdl:20.500.14722/canvas:NL-HaNA_1.04.02_10071_0260',
  type: 'Canvas',
};
const pointer = { id: 'https://example.org/annotations#annotation:190', type: 'Annotation', partOf: canvas };

describe('reference row data', () => {
  it('shows a readable source citation before the preview is fetched', () => {
    const item = getEntityReferenceItem(pointer);
    expect(item.title).toBeUndefined();
    expect(item.metadata).toBe('NL-HaNA 1.04.02 · 10071 · 0260');
    expect(item.href.split('?')[0]).toBe('/hdl:20.500.14722/inventory:10071/0260');
    expect(item.internal).toBe(true);
    expect(item.thumbnail).toBeUndefined();
  });

  it('uses real quoted context and a small full-page IIIF image', () => {
    const item = getEntityReferenceItem(pointer, {
      target: [
        { type: 'SpecificResource', source: { type: 'Annotation' }, selector: [
          { type: 'TextQuoteSelector', prefix: 'met het schip ', exact: "'s heeren arends kerke", suffix: ', ingevolge de' },
          { type: 'TextPositionSelector', start: 364, end: 386 },
        ] },
        { type: 'SpecificResource', source: {
          type: ['Image', 'DigitalObject'],
          id: 'https://service.archief.nl/iipsrv?IIIF=/scan.jp2/full/max/0/default.jpg',
        } },
      ],
    });
    expect(item.quote).toEqual({ prefix: 'met het schip ', exact: "'s heeren arends kerke", suffix: ', ingevolge de' });
    expect(item.thumbnail).toBe('https://service.archief.nl/iipsrv?IIIF=/scan.jp2/full/320,/0/default.jpg');
    expect(new URL(item.href, 'https://example.org').searchParams.get('annotation')).toBe(pointer.id);
  });

  it('preserves an annotation link when there is no known canvas', () => {
    const item = getEntityReferenceItem({ id: pointer.id });
    expect(item.title).toBe('Corpus mention');
    expect(item.href).toBe(pointer.id);
    expect(item.internal).toBe(false);
    expect(item.metadata).toBeUndefined();
  });
});
