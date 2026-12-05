import { describe, expect, it } from 'vitest';
import type { Offsets } from '@knaw-huc/faceted-search-react';
import { createCanvasId } from '@globalise/common/uri';
import type { TextRangeMapping } from './calculateHtrOffsets';
import type { CutSnippet } from './cutSnippets';
import { locateSnippets, toDocumentSnippets, withoutRepeatedHits } from './locateSnippets';
import { findCopyAtEnd, skipRepeats } from './repeatedText';

const scan = (page: string) => createCanvasId({ inventory: '1818', page });

// A text of three scans: 0–40 on scan 647, 40–80 on 648, 80–130 on 649
const mappings: TextRangeMapping[] = [
  { normalizedFrom: 0, normalizedTo: 40, canvasId: scan('0647'), htrPageOffset: 0 },
  { normalizedFrom: 40, normalizedTo: 80, canvasId: scan('0648'), htrPageOffset: 0 },
  { normalizedFrom: 80, normalizedTo: 130, canvasId: scan('0649'), htrPageOffset: 0 },
];

// A snippet with its first hit at this place in the text
const cutAt = (start: number, end: number): CutSnippet => ({ firstHit: { start, end }, snippet: { text: 'aaa peper bbb', hits: [{ start: 4, end: 9 }] } });
const locate = (snippets: CutSnippet[], lines: TextRangeMapping[]) => locateSnippets(snippets, lines).map(({ page }) => page);

describe(locateSnippets.name, () => {
  it('finds the page of the scan of each snippet, and keeps its text and its hits', () => {
    expect(locateSnippets([cutAt(31, 36), cutAt(77, 82), cutAt(120, 125)], mappings)).toEqual([
      { text: 'aaa peper bbb', hits: [{ start: 4, end: 9 }], page: '0647' },
      { text: 'aaa peper bbb', hits: [{ start: 4, end: 9 }], page: '0648' },
      { text: 'aaa peper bbb', hits: [{ start: 4, end: 9 }], page: '0649' },
    ]);
  });

  it('takes the scan that the hit ends on, for a hit that starts between two lines', () => {
    const lines: TextRangeMapping[] = [
      { normalizedFrom: 0, normalizedTo: 30, canvasId: scan('0647'), htrPageOffset: 0 },
      { normalizedFrom: 32, normalizedTo: 80, canvasId: scan('0648'), htrPageOffset: 0 },
    ];

    expect(locate([cutAt(31, 36)], lines)).toEqual(['0648']);
  });

  it('counts the place of a hit without the text that the index repeats before it', () => {
    // The index has ten characters twice on scan 647, so its hit at 70 is at 60 in the document
    const lines: TextRangeMapping[] = [
      { normalizedFrom: 0, normalizedTo: 65, canvasId: scan('0647'), htrPageOffset: 0 },
      { normalizedFrom: 65, normalizedTo: 120, canvasId: scan('0648'), htrPageOffset: 0 },
    ];
    const located = locateSnippets([cutAt(70, 77)], lines, ({ start, end }) => ({ start: start - 10, end: end - 10 }));

    expect(located.map(({ page }) => page)).toEqual(['0647']);
  });

  it('has no scan for a hit in a part of the text that no scan has', () => {
    const [firstScan] = mappings;

    expect(locate([cutAt(31, 36), cutAt(70, 77)], [firstScan])).toEqual(['0647', undefined]);
  });

  it('has no scans without the offset database', () => {
    expect(locate([cutAt(31, 36)], [])).toEqual([undefined]);
  });
});

describe(toDocumentSnippets.name, () => {
  // A document of two scans whose last part the index has twice, as it has of 3 in 10 documents
  const document = 'In\'t Casteel de goede Hoop 17 Feb„y 1735. Caij e Jan Almees aan de Edele groot Agtb. ';
  const lastPart = 'Heeren Bewindhebberen ter Praesidiale Camer Amsterdam. ';
  const plainText = `${document}${lastPart}${lastPart}`;
  const lines: TextRangeMapping[] = [
    { normalizedFrom: 0, normalizedTo: document.length, canvasId: scan('0647'), htrPageOffset: 0 },
    { normalizedFrom: document.length, normalizedTo: document.length + lastPart.length - 1, canvasId: scan('0648'), htrPageOffset: 0 },
  ];
  const copyAtEnd = findCopyAtEnd(plainText, lines[1].normalizedTo)!;
  const hits = [...plainText.matchAll(/Camer/g)].map(({ index }) => ({ start: index, end: index + 'Camer'.length }));
  const found = { plainText, hits, mappings: lines, toTextRange: skipRepeats(plainText, [copyAtEnd]), copyAtEnd };

  it('gives one snippet for a hit that the index has twice, on its scan, with the hit marked', () => {
    const snippets = toDocumentSnippets(found, 200);

    expect(hits).toHaveLength(2);
    expect(snippets).toHaveLength(1);
    expect(snippets[0].page).toBe('0648');
    expect(snippets[0].hits.map(({ start, end }) => snippets[0].text.slice(start, end))).toEqual(['Camer']);
  });

  it('ends the snippet where the document ends, without the copy that the index has after it', () => {
    const [snippet] = toDocumentSnippets(found, 200);

    expect(snippet.text).toBe(`${document}${lastPart}`.trimEnd());
    // Without the place of the copy the snippet runs on into it
    expect(toDocumentSnippets({ ...found, copyAtEnd: undefined }, 200)[0].text).toBe(plainText.trimEnd());
  });
});

describe(withoutRepeatedHits.name, () => {
  // The index has the first 40 characters of the document twice
  const toTextRange = ({ start, end }: Offsets) => (start >= 40 ? { start: start - 40, end: end - 40 } : { start, end });

  it('leaves out a hit that is the same place in the document as one before it: the index has that text twice', () => {
    const hits = [{ start: 31, end: 36 }, { start: 71, end: 76 }, { start: 110, end: 117 }];

    expect(withoutRepeatedHits(hits, toTextRange)).toEqual([{ start: 31, end: 36 }, { start: 110, end: 117 }]);
  });

  it('keeps every hit of a text that the index has once', () => {
    const hits = [{ start: 31, end: 36 }, { start: 71, end: 76 }];

    expect(withoutRepeatedHits(hits)).toEqual(hits);
  });

  it('keeps each hit in text that the document does not have at all: an empty place is no place of the document', () => {
    const nowhere = () => ({ start: 5, end: 5 });

    expect(withoutRepeatedHits([{ start: 31, end: 36 }, { start: 71, end: 76 }], nowhere)).toHaveLength(2);
  });
});
