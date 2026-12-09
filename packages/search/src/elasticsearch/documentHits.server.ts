import type { SearchHighlightField } from '@elastic/elasticsearch/lib/api/types';
import type { TextRangeMapping } from './calculateHtrOffsets';
import { findHitsInPassages, findHitsInText, type HitsInText } from './findHitsInText';
import { countThroughDocument } from './scanOffsets';
import { selectTextRangeMappings } from './selectTextRangeMappings.server';
import { findTextRanges, type TextRanges } from './textOffsets.server';
import { snippetSize } from '../indices/documents/snippets';

// All of the text of a document, with the hits marked in it
const allHitsOfText: SearchHighlightField = { type: 'annotated', number_of_fragments: 0 };

// As many passages as the index gives of a long document: every hit of all but a few searches
const maxPassages = 10_000;
const passagesOfHits: SearchHighlightField = { type: 'annotated', number_of_fragments: maxPassages, fragment_size: snippetSize };

/**
 * From this many scans on a document is long: its hits are asked for as the passages around
 * them, and not as all of its text with the hits marked. The index writes a text of four to five
 * million characters with its marks in 7 to 15 seconds, longer than the page waits, and the
 * passages of the same document in 0.2 (DECISIONS.md, decisions 362 and 370). 885 of the 337,830
 * documents are this long.
 */
export const longDocumentScans = 400;

/** Whether a document is long, by its name, which has its first and its last scan: `…_7619_0023-0938` */
export function isLongDocument(document: string): boolean {
  const [, first, last] = /_(\d+)-(\d+)$/.exec(document) ?? [];
  return first !== undefined && Number(last) - Number(first) + 1 >= longDocumentScans;
}

/**
 * What the index is asked for to get every hit of a search in a document: all of its text with
 * the hits marked in it, or for a long document the passages around the hits. The request also
 * asks for the text itself (`_source: ['annotatedText']`), in which the places of the hits are
 * counted.
 */
export function toHitsHighlight(document: string): SearchHighlightField {
  return isLongDocument(document) ? passagesOfHits : allHitsOfText;
}

/** The hits of a search in the text of a document, and what places them on its scans */
export type DocumentHits = HitsInText & TextRanges & {
  // The lines of the offset database: which part of the text is on which scan
  mappings: TextRangeMapping[];
};

/**
 * The hits of a search in a document, at their places in its text, with what is needed to find
 * the scan of each: for the snippets of the result list and for the hits of the viewer, which
 * agree because they are placed here. `marked` is what the index answered to `toHitsHighlight`:
 * the text of the document with the hits marked in it, or the passages of a long document;
 * `annotatedText` is the text as the index has it.
 */
export async function locateDocumentHits(document: string, marked: readonly string[], annotatedText: string): Promise<DocumentHits> {
  const found = isLongDocument(document) ? findHitsInPassages(marked, annotatedText) : findHitsInText(marked[0], annotatedText);
  const mappings = countThroughDocument(selectTextRangeMappings(document));
  return { ...found, mappings, ...await findTextRanges(document, found.plainText, mappings) };
}
