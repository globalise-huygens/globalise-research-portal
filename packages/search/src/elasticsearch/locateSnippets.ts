import type { Offsets } from '@knaw-huc/faceted-search-react';
import { parseCanvasId } from '@globalise/common/uri';
import type { Snippet } from '../indices/documents/snippets';
import { calculateHtrOffsets, type TextRangeMapping } from './calculateHtrOffsets';
import { cutSnippets, type CutSnippet } from './cutSnippets';
import { sameRange, type ToTextRange } from './repeatedText';

/** The text of a document as the index has it, the hits of a search in it, and what places them on its scans */
export type HitsOfDocument = {
  plainText: string;
  hits: readonly Offsets[];
  mappings: TextRangeMapping[];
  toTextRange?: ToTextRange;
  // The copy that the index has of the end of the document, if any
  copyAtEnd?: Offsets;
};

/**
 * The snippets of the text of a document for a search, each a passage of about `size` characters
 * around its hits (cutSnippets.ts), with the scan it is on. The index has some of the text
 * twice: a hit in such a repeat is the hit in the text that it repeats, and has no snippet of
 * its own, and the copy at the end of a document is no text for a snippet to run on into.
 */
export function toDocumentSnippets({ plainText, hits, mappings, toTextRange, copyAtEnd }: HitsOfDocument, size: number): Snippet[] {
  const cut = cutSnippets(plainText, withoutRepeatedHits(hits, toTextRange), size, copyAtEnd ? [copyAtEnd] : []);
  return locateSnippets(cut, mappings, toTextRange);
}

/**
 * The hits of a document without the ones that are the same place in the document as a hit
 * before them. The index has some text twice that the document has once (repeatedText.ts), and
 * with it its hits; `toTextRange` gives the place in the document of a part of the text of the
 * index. A hit in text that the document does not have at all is an empty place, which is no
 * place of the document: each of those is kept.
 */
export function withoutRepeatedHits(hits: readonly Offsets[], toTextRange: ToTextRange = sameRange): Offsets[] {
  const places = new Set<string>();
  return hits.filter((hit) => {
    const { start, end } = toTextRange(hit);
    const place = `${start}-${end}`;
    if (end > start && places.has(place)) {
      return false;
    }
    places.add(place);
    return true;
  });
}

/**
 * The snippets of a document, each with the page of the scan that it is on: the scan of its
 * first hit, found as the viewer finds it. `mappings` say which part of the text is on which
 * scan (the offset database), in the order of the text; `toTextRange` gives the place in that
 * text of a part of the text of the index, which the snippets are cut from. A snippet in a part
 * of the text that no scan has, has no page.
 */
export function locateSnippets(
  snippets: readonly CutSnippet[],
  mappings: TextRangeMapping[],
  toTextRange: ToTextRange = sameRange,
): Snippet[] {
  const pages = calculateHtrOffsets(snippets.map(({ firstHit }) => toTextRange(firstHit)), mappings)
    .map(([onFirstScan]) => onFirstScan && parseCanvasId(onFirstScan.canvasId)?.page);
  return snippets.map(({ snippet }, at) => ({ ...snippet, page: pages[at] }));
}
