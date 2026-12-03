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

const locate = (snippets: string[], lines: TextRangeMapping[]) => locateSnippets(snippets.map(toSnippet), text, lines);

describe(locateSnippets.name, () => {
  it('finds the scan of each snippet, without the zeros in front of its number', () => {
    expect(locate([`aaa ${hit('peper')} bbb`], mappings)).toEqual(['647']);
  });

  it('finds a text that is in the document more than once in its own place, in the order of the snippets', () => {
    const snippets = [` ${hit('peper')} `, ` ${hit('peper')} `, ` ${hit('peper')}`];

    expect(locate(snippets, mappings)).toEqual(['647', '648', '649']);
  });

  it('takes the scan of the hit, for a snippet that starts on the scan before', () => {
    // The snippet starts at 32, on scan 647; its hit "nagelen" starts at 70, on scan 648
    const snippet = `eper ${'b'.repeat(33)}${hit('nagelen')}`;

    expect(locate([snippet], mappings)).toEqual(['648']);
  });

  it('has no scan for a snippet that is not in the text, and goes on with the next', () => {
    expect(locate([hit('kaneel'), `aaa ${hit('peper')}`], mappings)).toEqual([undefined, '647']);
  });

  it('takes the scan that the hit ends on, for a hit that starts between two lines', () => {
    // "peper" is at 31 to 36
    const lines: TextRangeMapping[] = [
      { normalizedFrom: 0, normalizedTo: 30, canvasId: scan('0647'), htrPageOffset: 0 },
      { normalizedFrom: 32, normalizedTo: 80, canvasId: scan('0648'), htrPageOffset: 0 },
    ];

    expect(locate([`aaa ${hit('peper')} bbb`], lines)).toEqual(['648']);
  });

  it('counts the place of a hit without the text that the index repeats before it', () => {
    // The index has ten characters twice on scan 647, so its "nagelen" at 70 is at 60 in the document
    const scans = locateSnippets([toSnippet(`b${hit('nagelen')}`)], text, [
      { normalizedFrom: 0, normalizedTo: 65, canvasId: scan('0647'), htrPageOffset: 0 },
      { normalizedFrom: 65, normalizedTo: 120, canvasId: scan('0648'), htrPageOffset: 0 },
    ], (offset) => offset - 10);

    expect(scans).toEqual(['647']);
  });

  it('has no scan for a hit in a part of the text that no scan has', () => {
    const [firstScan] = mappings;

    expect(locate([`aaa ${hit('peper')} bbb`, `b${hit('nagelen')}`], [firstScan])).toEqual(['647', undefined]);
  });

  it('has no scans without the offset database', () => {
    expect(locate([`aaa ${hit('peper')}`], [])).toEqual([undefined]);
  });
});
