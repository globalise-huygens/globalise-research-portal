import { type AnnotatedSegment, isHit, parseAnnotatedText } from './parseAnnotatedText';

export type HitsInText = {
  // The text of the document, without its annotations
  plainText: string;
  // The hits of a search, at their places in that text
  hits: AnnotatedSegment[];
};

/**
 * The hits of a search in a document, at their places in its text. The index gives the text with
 * its hits marked (`markedText`) without the white space that the text starts with: a document
 * that starts with a header starts with the end of a line. The offset database counts from the
 * start of the text as the index has it (`annotatedText`), so the hits are counted from there.
 */
export function findHitsInText(markedText: string, annotatedText: string): HitsInText {
  const { plainText } = parseAnnotatedText(annotatedText);
  const marked = parseAnnotatedText(markedText);
  const leftOut = countSpaceAtStart(plainText) - countSpaceAtStart(marked.plainText);
  return {
    plainText,
    hits: marked.segments.filter(isHit).map((hit) => ({ ...hit, start: hit.start + leftOut, end: hit.end + leftOut })),
  };
}

function countSpaceAtStart(text: string): number {
  return text.length - text.trimStart().length;
}
