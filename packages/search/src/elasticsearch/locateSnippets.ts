import type { Offsets } from '@knaw-huc/faceted-search-react';
import { parseCanvasId } from '@globalise/common/uri';
import type { Snippet } from '../indices/documents/snippets';
import { calculateHtrOffsets, type TextRangeMapping } from './calculateHtrOffsets';
import { sameRange, type ToTextRange } from './repeatedText';

/**
 * The snippets of a document, each with the page of the scan that it is on: the scan of its
 * first hit, found as the viewer finds it. `snippets` are in the order of the text, as the index
 * gives them, so each is looked for after the one before; a text that is in the document twice
 * is then found in its own place. `mappings` say which part of the text is on which scan (the
 * offset database), in the order of the text; `toTextRange` gives the place in that text of a
 * part of `plainText`, the text of the index. A snippet that is not found in the text, or in a
 * part that no scan has, has no page.
 *
 * The index has some text twice that the document has once (repeatedText.ts). A snippet of
 * which the first hit is the same place in the document as that of a snippet before it is left
 * out: it is the same passage.
 */
export function locateSnippets(
  snippets: readonly Snippet[],
  plainText: string,
  mappings: TextRangeMapping[],
  toTextRange: ToTextRange = sameRange,
): Snippet[] {
  let searchFrom = 0;
  const places = new Set<string>();
  const located = snippets.flatMap((snippet): { snippet: Snippet; firstHit?: Offsets }[] => {
    const start = plainText.indexOf(snippet.text, searchFrom);
    if (start === -1) {
      return [{ snippet }];
    }
    searchFrom = start + snippet.text.length;
    const [hit = { start: 0, end: snippet.text.length }] = snippet.hits;
    const firstHit = toTextRange({ start: start + hit.start, end: start + hit.end });
    const place = `${firstHit.start}-${firstHit.end}`;
    // Text that the document does not have at all is an empty place, which is no passage of the document
    if (firstHit.end > firstHit.start && places.has(place)) {
      return [];
    }
    places.add(place);
    return [{ snippet, firstHit }];
  });

  const pages = calculateHtrOffsets(located.flatMap(({ firstHit }) => firstHit ?? []), mappings)
    .map(([onFirstScan]) => onFirstScan && parseCanvasId(onFirstScan.canvasId)?.page);
  let placed = 0;
  return located.map(({ snippet, firstHit }) => ({ ...snippet, page: firstHit ? pages[placed++] : undefined }));
}
