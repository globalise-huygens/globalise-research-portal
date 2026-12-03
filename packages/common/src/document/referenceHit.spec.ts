import { describe, expect, it } from 'vitest';
import { referenceHit, referenceMatchesCanvas } from './referenceHit.ts';

const base = 'https://id.globalise.nl/hdl:20.500.14722/';
const uri = `${base}annotations:entities:NL-HaNA_1.04.02_10071_0260#annotation:190`;
const canvas = `${base}canvas:NL-HaNA_1.04.02_10071_0260`;
const target = (kind: string, start: number, end: number) => ({
  source: { id: `${base}annotations:transcriptions:NL-HaNA_1.04.02_10071_0260#page-${kind}` },
  selector: [{ type: 'TextQuoteSelector', exact: "'s heeren arends kerke" }, { type: 'TextPositionSelector', start, end }],
});

describe('reference hit navigation', () => {
  it('uses the exact HTR position rather than normalized offsets or a name search', () => {
    const hit = referenceHit({ target: [target('normalized', 364, 386), target('htr', 370, 393)] }, uri, canvas);
    expect(hit).toMatchObject({ start: 370, end: 393, canvasId: canvas, esHitIndex: 0 });
    expect(hit?.id).not.toBe(uri);
  });

  it('matches canonical ID and data hosts for the same scan', () => {
    expect(referenceMatchesCanvas(uri, canvas.replace('id.globalise.nl', 'data.globalise.huygens.knaw.nl'))).toBe(true);
  });

  it('does not highlight a mention on another scan or an external URI', () => {
    expect(referenceHit({ target: target('htr', 370, 393) }, uri, canvas.replace('_0260', '_0261'))).toBeNull();
    expect(referenceMatchesCanvas(uri.replace('id.globalise.nl', 'example.org'), canvas)).toBe(false);
  });

  it('rejects invalid bounds and avoids treating normalized offsets as diplomatic offsets', () => {
    for (const [start, end] of [[-1, 2], [5, 5], [6, 5], [0.5, 2]]) {
      expect(referenceHit({ target: target('htr', start, end) }, uri, canvas)).toBeNull();
    }
    expect(referenceHit({ target: target('normalized', 364, 386) }, uri, canvas)).toBeNull();
  });
});
