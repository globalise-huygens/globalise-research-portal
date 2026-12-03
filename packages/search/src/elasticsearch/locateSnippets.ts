import type { Offsets } from '@knaw-huc/faceted-search-react';
import { parseCanvasId } from '@globalise/common/uri';
import type { Snippet } from '../indices/documents/snippets';
import { calculateHtrOffsets, type TextRangeMapping } from './calculateHtrOffsets';
import { sameOffset, type ToTextOffset } from './repeatedText';

/**
 * The scan that each snippet of a document is on: the scan of its first hit, found as the viewer
 * finds it. `snippets` are in the order of the text, as the index gives them, so each is looked
 * for after the one before; a text that is in the document twice is then found in its own place.
 * `mappings` say which part of the text is on which scan (the offset database), in the order of
 * the text; `toTextOffset` gives the place in that text of a place in `plainText`, the text of
 * the index. A snippet that is not found in the text, or in a part that no scan has, has no scan.
 */
export function locateSnippets(
  snippets: readonly Snippet[],
  plainText: string,
  mappings: TextRangeMapping[],
  toTextOffset: ToTextOffset = sameOffset,
): (string | undefined)[] {
  let searchFrom = 0;
  const hits = snippets.map(({ text, marks }): Offsets | undefined => {
    const start = plainText.indexOf(text, searchFrom);
    if (start === -1) {
      return undefined;
    }
    searchFrom = start + text.length;
    const hit = marks.find(({ isHit }) => isHit) ?? { start: 0, end: text.length };
    return { start: toTextOffset(start + hit.start), end: toTextOffset(start + hit.end) };
  });

  const scans = calculateHtrOffsets(hits.filter((hit) => hit !== undefined), mappings)
    .map(([onFirstScan]) => onFirstScan && toScanNumber(onFirstScan.canvasId));
  let located = 0;
  return hits.map((hit) => (hit ? scans[located++] : undefined));
}

// The number of a scan in its inventory number, as an archive counts them: "647" of scan 0647
function toScanNumber(canvasId: string): string | undefined {
  return parseCanvasId(canvasId)?.page.replace(/^0+(?=.)/, '');
}
