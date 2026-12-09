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

/**
 * The hits of a search in a document, from the passages around them that the index gives
 * (`passages`, in the order of the text) in place of all of its text: each passage is found in
 * the text of the document, and its hits are counted from there. The same hits at the same
 * places as `findHitsInText` gives for the whole text (DECISIONS.md, decision 370). A passage
 * that the text does not have, which should not be, has no hits.
 */
export function findHitsInPassages(passages: readonly string[], annotatedText: string): HitsInText {
  const { plainText } = parseAnnotatedText(annotatedText);
  const hits: AnnotatedSegment[] = [];
  let from = 0;
  for (const passage of passages) {
    const { plainText: text, segments } = parseAnnotatedText(passage);
    // The index cuts a passage with or without the white space around it
    const spaceBefore = countSpaceAtStart(text);
    const words = text.trim();
    // After the passage before it: a text can have the same passage twice
    const found = words === '' ? -1 : [plainText.indexOf(words, from), plainText.indexOf(words)].find((at) => at >= 0);
    if (found === undefined || found < 0) {
      continue;
    }
    const moved = found - spaceBefore;
    hits.push(...segments.filter(isHit).map((hit) => ({ ...hit, start: hit.start + moved, end: hit.end + moved })));
    from = found + 1;
  }
  return { plainText, hits };
}

function countSpaceAtStart(text: string): number {
  return text.length - text.trimStart().length;
}
