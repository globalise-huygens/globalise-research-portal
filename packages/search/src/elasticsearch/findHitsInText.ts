import { type AnnotatedSegment, isHit, isHitTerm, parseAnnotatedText } from './parseAnnotatedText';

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
 * places as `findHitsInText` gives for the whole text (DECISIONS.md, decisions 370 and 376). A
 * passage that the text does not have, which should not be, has no hits.
 */
export function findHitsInPassages(passages: readonly string[], annotatedText: string): HitsInText {
  const { plainText, segments } = parseAnnotatedText(annotatedText);
  const annotated = new Map(segments.map((segment) => [segment.start, segment]));
  const hits: AnnotatedSegment[] = [];
  let from = 0;
  for (const passage of passages) {
    const { plainText: text, segments: marked } = parseAnnotatedText(passage);
    // The index cuts a passage with or without the white space around it
    const spaceBefore = countSpaceAtStart(text);
    const words = text.trim();
    const found = words === ''
      ? undefined
      : findPassage(plainText, words, from, (at) => marked.every((segment) => isAnnotatedAt(segment, at - spaceBefore, annotated)));
    if (found === undefined) {
      continue;
    }
    const moved = found - spaceBefore;
    hits.push(...marked.filter(isHit).map((hit) => ({ ...hit, start: hit.start + moved, end: hit.end + moved })));
    // The passages do not overlap: the next one is after all of this one, not inside it
    from = found + words.length;
  }
  return { plainText, hits };
}

// A passage of a few words can be in the text many times: not every place is tried
const maxPlacesTried = 50;

/**
 * Where a passage is in the text. A text can have the words of a passage more than once (a line
 * of a list, a heading), so the place is the first one from the end of the passage before it
 * where the text has the annotations of the passage (`fits`): a search for a tagged place marks
 * the line that is tagged, and not an untagged line with the same words before it. Without such
 * a place it is the first one from there with the words, or else the first one of the text.
 */
function findPassage(plainText: string, words: string, from: number, fits: (at: number) => boolean): number | undefined {
  const first = plainText.indexOf(words, from);
  for (let at = first, tried = 0; at >= 0 && tried < maxPlacesTried; at = plainText.indexOf(words, at + 1), tried++) {
    if (fits(at)) {
      return at;
    }
  }
  const anywhere = first >= 0 ? first : plainText.indexOf(words);
  return anywhere >= 0 ? anywhere : undefined;
}

// Whether the text has the annotations of a segment of a passage, when the passage starts at `moved`
function isAnnotatedAt(segment: AnnotatedSegment, moved: number, annotated: ReadonlyMap<number, AnnotatedSegment>): boolean {
  const annotations = segment.annotations.filter((annotation) => !isHitTerm(annotation));
  if (annotations.length === 0) {
    // A word that is marked as a hit and nothing else
    return true;
  }
  const inText = annotated.get(segment.start + moved);
  return inText?.end === segment.end + moved
    && inText.annotations.length === annotations.length
    && annotations.every((annotation) => inText.annotations.includes(annotation));
}

function countSpaceAtStart(text: string): number {
  return text.length - text.trimStart().length;
}
