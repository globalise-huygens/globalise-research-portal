import { describe, expect, it } from 'vitest';
import { isLongDocument, longDocumentScans, toHitsHighlight } from './documentHits.server';

describe(isLongDocument.name, () => {
  it('reads from the name of a document how many scans it has', () => {
    expect(isLongDocument('NL-HaNA_1.04.02_7619_0023-0938')).toBe(true);
    expect(isLongDocument('NL-HaNA_1.04.02_1968_0347-0350')).toBe(false);
    expect(isLongDocument(`NL-HaNA_1.04.02_1053_0001-${String(longDocumentScans).padStart(4, '0')}`)).toBe(true);
    expect(isLongDocument(`NL-HaNA_1.04.02_1053_0001-${String(longDocumentScans - 1).padStart(4, '0')}`)).toBe(false);
  });

  it('takes a name without scans for a document that is not long', () => {
    expect(isLongDocument('NL-HaNA_1.04.02_1053')).toBe(false);
    expect(isLongDocument('')).toBe(false);
  });
});

describe(toHitsHighlight.name, () => {
  it('asks for all of the text of a document, and for the passages around the hits of a long one', () => {
    expect(toHitsHighlight('NL-HaNA_1.04.02_1968_0347-0350')).toEqual({ type: 'annotated', number_of_fragments: 0 });
    expect(toHitsHighlight('NL-HaNA_1.04.02_7619_0023-0938')).toMatchObject({ type: 'annotated', number_of_fragments: 10_000 });
  });
});
