import { describe, expect, it } from 'vitest';
import { createCanvasId } from '@globalise/common/uri';
import type { TextRangeMapping } from './calculateHtrOffsets';
import { locateSnippets } from './locateSnippets';
import { toSnippet } from './toSnippet';

const hit = (word: string) => `[${word}](_hit_term=${word})`;
const scan = (page: string) => createCanvasId({ inventory: '1818', page });

// A text of three scans: 0–40 on scan 647, 40–80 on 648, 80–120 on 649
const text = `${'a'.repeat(30)} peper ${'b'.repeat(33)}nagelen peper ${'c'.repeat(40)} peper`;
const mappings: TextRangeMapping[] = [
  { normalizedFrom: 0, normalizedTo: 40, canvasId: scan('0647'), htrPageOffset: 0 },
  { normalizedFrom: 40, normalizedTo: 80, canvasId: scan('0648'), htrPageOffset: 0 },
  { normalizedFrom: 80, normalizedTo: 130, canvasId: scan('0649'), htrPageOffset: 0 },
];

const locate = (snippets: string[], lines: TextRangeMapping[]) => locateSnippets(snippets.map(toSnippet), text, lines).map(({ page }) => page);

describe(locateSnippets.name, () => {
  it('finds the page of the scan of each snippet', () => {
    expect(locate([`aaa ${hit('peper')} bbb`], mappings)).toEqual(['0647']);
  });

  it('finds a text that is in the document more than once in its own place, in the order of the snippets', () => {
    const snippets = [` ${hit('peper')} `, ` ${hit('peper')} `, ` ${hit('peper')}`];

    expect(locate(snippets, mappings)).toEqual(['0647', '0648', '0649']);
  });

  it('takes the scan of the hit, for a snippet that starts on the scan before', () => {
    // The snippet starts at 32, on scan 647; its hit "nagelen" starts at 70, on scan 648
    const snippet = `eper ${'b'.repeat(33)}${hit('nagelen')}`;

    expect(locate([snippet], mappings)).toEqual(['0648']);
  });

  it('has no scan for a snippet that is not in the text, and goes on with the next', () => {
    expect(locate([hit('kaneel'), `aaa ${hit('peper')}`], mappings)).toEqual([undefined, '0647']);
  });

  it('takes the scan that the hit ends on, for a hit that starts between two lines', () => {
    // "peper" is at 31 to 36
    const lines: TextRangeMapping[] = [
      { normalizedFrom: 0, normalizedTo: 30, canvasId: scan('0647'), htrPageOffset: 0 },
      { normalizedFrom: 32, normalizedTo: 80, canvasId: scan('0648'), htrPageOffset: 0 },
    ];

    expect(locate([`aaa ${hit('peper')} bbb`], lines)).toEqual(['0648']);
  });

  it('counts the place of a hit without the text that the index repeats before it', () => {
    // The index has ten characters twice on scan 647, so its "nagelen" at 70 is at 60 in the document
    const scans = locateSnippets([toSnippet(`b${hit('nagelen')}`)], text, [
      { normalizedFrom: 0, normalizedTo: 65, canvasId: scan('0647'), htrPageOffset: 0 },
      { normalizedFrom: 65, normalizedTo: 120, canvasId: scan('0648'), htrPageOffset: 0 },
    ], ({ start, end }) => ({ start: start - 10, end: end - 10 }));

    expect(scans.map(({ page }) => page)).toEqual(['0647']);
  });

  it('leaves out a snippet that is the same place in the document as one before it: the index has that text twice', () => {
    // The index has the first 40 characters of the document twice
    const twice = `${text.slice(0, 40)}${text}`;
    const toTextRange = ({ start, end }: { start: number; end: number }) => (start >= 40 ? { start: start - 40, end: end - 40 } : { start, end });
    const snippets = [`aaa ${hit('peper')}`, `aaa ${hit('peper')}`, `b${hit('nagelen')}`].map(toSnippet);

    const found = locateSnippets(snippets, twice, mappings, toTextRange);

    expect(found.map(({ text: snippet, page }) => [snippet, page])).toEqual([['aaa peper', '0647'], ['bnagelen', '0648']]);
  });

  it('keeps each snippet of text that the document does not have at all: an empty place is no passage', () => {
    const nowhere = () => ({ start: 5, end: 5 });

    expect(locateSnippets([`aaa ${hit('peper')}`, ` ${hit('peper')} `].map(toSnippet), text, mappings, nowhere)).toHaveLength(2);
  });

  it('has no scan for a hit in a part of the text that no scan has', () => {
    const [firstScan] = mappings;

    expect(locate([`aaa ${hit('peper')} bbb`, `b${hit('nagelen')}`], [firstScan])).toEqual(['0647', undefined]);
  });

  it('has no scans without the offset database', () => {
    expect(locate([`aaa ${hit('peper')}`], [])).toEqual([undefined]);
  });
});
