import type { SearchHighlightField } from '@elastic/elasticsearch/lib/api/types';
import type { TextRangeMapping } from './calculateHtrOffsets';
import { findHitsInText, type HitsInText } from './findHitsInText';
import { countThroughDocument } from './scanOffsets';
import { selectTextRangeMappings } from './selectTextRangeMappings.server';
import { findTextRanges, type TextRanges } from './textOffsets.server';

/**
 * What the index is asked for to get every hit of a search in a document: all of its text, with
 * the hits marked in it. The request also asks for the text itself (`_source: ['annotatedText']`),
 * in which the places of the hits are counted.
 */
export const allHitsOfText: SearchHighlightField = { type: 'annotated', number_of_fragments: 0 };

/** The hits of a search in the text of a document, and what places them on its scans */
export type DocumentHits = HitsInText & TextRanges & {
  // The lines of the offset database: which part of the text is on which scan
  mappings: TextRangeMapping[];
};

/**
 * The hits of a search in a document, at their places in its text, with what is needed to find
 * the scan of each: for the snippets of the result list and for the hits of the viewer, which
 * agree because they are placed here. `markedText` is the text of the document with the hits
 * marked in it (`allHitsOfText`), `annotatedText` that text as the index has it.
 */
export async function locateDocumentHits(document: string, markedText: string, annotatedText: string): Promise<DocumentHits> {
  const found = findHitsInText(markedText, annotatedText);
  const mappings = countThroughDocument(selectTextRangeMappings(document));
  return { ...found, mappings, ...await findTextRanges(document, found.plainText, mappings) };
}
