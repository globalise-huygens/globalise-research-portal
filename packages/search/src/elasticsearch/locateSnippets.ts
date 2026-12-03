import type { Offsets } from '@knaw-huc/faceted-search-react';
import { parseCanvasId } from '@globalise/common/uri';
import type { Snippet } from '../indices/documents/snippets';
import { calculateHtrOffsets, type TextRangeMapping } from './calculateHtrOffsets';
import { sameRange, type ToTextRange } from './repeatedText';

/**
 * The page of the scan that each snippet of a document is on: the scan of its first hit, found
 * as the viewer finds it. `snippets` are in the order of the text, as the index gives them, so
 * each is looked for after the one before; a text that is in the document twice is then found in
 * its own place. `mappings` say which part of the text is on which scan (the offset database),
 * in the order of the text; `toTextRange` gives the place in that text of a part of `plainText`,
 * the text of the index. A snippet that is not found in the text, or in a part that no scan has,
 * has no page.
 */
export function locateSnippets(
  snippets: readonly Snippet[],
  plainText: string,
  mappings: TextRangeMapping[],
  toTextRange: ToTextRange = sameRange,
): (string | undefined)[] {
  let searchFrom = 0;
  const firstHits = snippets.map(({ text, hits }): Offsets | undefined => {
    const start = plainText.indexOf(text, searchFrom);
    if (start === -1) {
      return undefined;
    }
    searchFrom = start + text.length;
    const [hit = { start: 0, end: text.length }] = hits;
    return toTextRange({ start: start + hit.start, end: start + hit.end });
  });

  const pages = calculateHtrOffsets(firstHits.filter((hit) => hit !== undefined), mappings)
    .map(([onFirstScan]) => onFirstScan && parseCanvasId(onFirstScan.canvasId)?.page);
  let located = 0;
  return firstHits.map((hit) => (hit ? pages[located++] : undefined));
}
