import type { Offsets } from '@knaw-huc/faceted-search-react';
import type { TextRangeMapping } from './calculateHtrOffsets';

// How much of the text has to follow a repeat for the repeat to end there, and how long a repeat
// can be that ends so: a long piece of text is not found by chance, a short one is. The short
// ones are for a repeat that is followed closely by the next ("CompComp„ss")
const anchors = [
  { length: 16, maxRepeatLength: 1000 },
  { length: 8, maxRepeatLength: 100 },
  { length: 4, maxRepeatLength: 40 },
  { length: 2, maxRepeatLength: 20 },
];
const [longAnchor, ...shortAnchors] = anchors;
// Two texts that are alike again this soon after a character have a character that differs, no repeat
const sameAgainLength = 8;
// How far the text of an inventory number is read for where a document goes on: it can have the
// text of another part of the page in between
const maxTextBetween = 6000;
// How much of a text is looked for in the text of its inventory number, to find where it starts,
// and in how many places that start as it does
const startLength = 30;
const maxStarts = 1000;

/**
 * The parts of the text of a document in the index that the document itself does not have. Where
 * two annotations of a text overlap, the index has the text that they share twice ("'s CompComp„s"
 * for "'s Comp„s"), and a table can have cells there that the document lacks. All that follows
 * is then further on in the index than in the document, and the offset database counts in the
 * document. `indexText` is read next to `text`, a text that has the document without repeats:
 * where they differ, the index is skipped up to where it goes on as the text does, or the text up
 * to where it goes on as the index does.
 *
 * @returns the repeats in the order of the text, or undefined when the two are not the same text
 */
export function findRepeats(indexText: string, text: string): Offsets[] | undefined {
  const repeats: Offsets[] = [];
  let differences = 0;
  let at = 0;
  let textAt = 0;

  while (at < indexText.length && textAt < text.length) {
    if (indexText[at] !== text[textAt] && !isSameAgain(indexText, at + 1, text, textAt + 1)) {
      const end = findEndOfRepeat(indexText, at, text, textAt, [longAnchor]);
      if (end !== undefined) {
        repeats.push({ start: at, end });
        at = end;
        continue;
      }
      const textGoesOn = findNext(text, textAt, indexText.slice(at, at + longAnchor.length), maxTextBetween);
      if (textGoesOn !== undefined) {
        textAt = textGoesOn;
        continue;
      }
      const shortEnd = findEndOfRepeat(indexText, at, text, textAt, shortAnchors);
      if (shortEnd !== undefined) {
        repeats.push({ start: at, end: shortEnd });
        at = shortEnd;
        continue;
      }
      // Now and then two texts differ; another text differs from the start
      if (++differences > 20 + at / 10) {
        return undefined;
      }
    }
    at++;
    textAt++;
  }
  return repeats;
}

function isSameAgain(indexText: string, at: number, text: string, textAt: number): boolean {
  return indexText.slice(at, at + sameAgainLength) === text.slice(textAt, textAt + sameAgainLength);
}

// Where the index goes on as the text does at `textAt`, after a repeat that starts at `at`
function findEndOfRepeat(indexText: string, at: number, text: string, textAt: number, ends: typeof anchors): number | undefined {
  for (const { length, maxRepeatLength } of ends) {
    const end = findNext(indexText, at, text.slice(textAt, textAt + length), maxRepeatLength);
    if (end !== undefined) {
      return end;
    }
  }
  return undefined;
}

// The first place after `from`, no further than `maxDistance`, where a text has `next`
function findNext(text: string, from: number, next: string, maxDistance: number): number | undefined {
  const distance = text.slice(from + 1, from + maxDistance + next.length).indexOf(next);
  return distance === -1 ? undefined : from + 1 + distance;
}

/**
 * The repeats of the text of a document in the index, found with the text of its inventory
 * number, which has the text of the document somewhere in it. A line of the one can end where the
 * other has a space, so all white space counts as a space. The text can start as the document
 * does in more places, a page header for one: `isRight` says whether the repeats that a place
 * gives are those of the document.
 *
 * @returns undefined when the text of the document is not found there
 */
export function findRepeatsWithin(
  indexText: string,
  inventoryText: string,
  isRight: (repeats: Offsets[]) => boolean = () => true,
): Offsets[] | undefined {
  const [index, inventory] = [indexText, inventoryText].map(withSpaces);
  const start = index.slice(0, startLength);
  let from = inventory.indexOf(start);
  for (let tried = 0; from !== -1 && tried < maxStarts; tried++) {
    // The document can be spread over more of the inventory number than it is long
    const repeats = findRepeats(index, inventory.slice(from, from + 2 * index.length + maxTextBetween));
    if (repeats && isRight(repeats)) {
      return repeats;
    }
    from = inventory.indexOf(start, from + 1);
  }
  return undefined;
}

const withSpaces = (text: string) => text.replace(/\s/g, ' ');

/** A text of the index without its repeats: the text of the document */
export function withoutRepeats(indexText: string, repeats: readonly Offsets[]): string {
  const kept: string[] = [];
  let from = 0;
  for (const { start, end } of repeats) {
    kept.push(indexText.slice(from, start));
    from = end;
  }
  return [...kept, indexText.slice(from)].join('');
}

// A shorter text can be at the end of a document twice by itself ("ditto. ditto.")
const minCopyLength = 20;
// How much of the document can follow the copy: its last words
const maxAfterCopy = 100;
// How many places that end as a copy would are tried as its start
const maxCopyStarts = 20;
// The last line of the offset database can end a character or two before the text does
const lineEndSlack = 2;

/**
 * The copy at the end of the text of a document in the index. The index has the last part of
 * many documents twice (more than 3 in 10, with a median of 290 characters, in a sample of 600
 * on 4 December 2026), sometimes with the last words of the document after it, and the offset
 * database has no lines for the second one. It is the longest text at the end, or a few words
 * before it, that the text also has right before it, and that the offset database has no lines
 * for: without it the text is no shorter than `linesEnd`, where the last line ends.
 */
export function findCopyAtEnd(indexText: string, linesEnd: number): Offsets | undefined {
  const textEnd = indexText.trimEnd().length;
  const maxLength = textEnd - linesEnd + lineEndSlack;
  let copy: Offsets | undefined;
  for (let end = textEnd; end > textEnd - maxAfterCopy && end >= 2 * minCopyLength && maxLength >= minCopyLength; end--) {
    const ending = indexText.slice(end - longAnchor.length, end);
    // A copy starts where the text before it ends as the copy does
    let before = indexText.lastIndexOf(ending, end - ending.length - minCopyLength);
    for (let tried = 0; before !== -1 && tried < maxCopyStarts; tried++) {
      const start = before + ending.length;
      const length = end - start;
      if (length > maxLength || start < length) {
        break;
      }
      const isLonger = length > (copy ? copy.end - copy.start : 0);
      if (isLonger && indexText.slice(start, end) === indexText.slice(start - length, start)) {
        copy = { start, end };
      }
      before = before === 0 ? -1 : indexText.lastIndexOf(ending, before - 1);
    }
  }
  return copy;
}

/** Whether a text ends where the lines of the offset database do: it has nothing that they don't */
export function endsWithLines(text: string, linesEnd: number): boolean {
  return text.trimEnd().length - linesEnd <= minCopyLength;
}

const letterOrDigit = /[\p{L}\p{N}]/u;

/**
 * How well a text fits the lines that the offset database has for it: the share of the lines,
 * among those with one character before the next line, that end where the text has no letter
 * or digit. All of them do when the text is the one that the database counts in; in a text
 * with repeats the lines end inside the words.
 *
 * @returns a number from 0 to 1; 1 without such lines
 */
export function fitLines(text: string, lines: readonly TextRangeMapping[]): number {
  let ends = 0;
  let fitting = 0;
  lines.forEach(({ normalizedTo }, at) => {
    const isBeforeNext = lines[at + 1]?.normalizedFrom === normalizedTo + 1;
    if (isBeforeNext && normalizedTo < text.length) {
      ends++;
      fitting += letterOrDigit.test(text[normalizedTo]) ? 0 : 1;
    }
  });
  return ends === 0 ? 1 : fitting / ends;
}

/** Where a part of the text of the index is in the text of the document, which has no repeats */
export type ToTextRange = (range: Offsets) => Offsets;

export const sameRange: ToTextRange = (range) => range;

/**
 * Counts a part of the text of the index without the repeats before it. A part that starts in a
 * repeat is a hit on the second of two annotations that overlap: it starts in the text that the
 * repeat is a copy of, so that the whole of it is in the document ("Comp„s" of "'s CompComp„s").
 * A part that is inside such a copy is the part of the text that it repeats. A part of text
 * that the document does not have at all is empty.
 */
export function skipRepeats(indexText: string, repeats: readonly Offsets[]): ToTextRange {
  if (repeats.length === 0) {
    return sameRange;
  }
  // Per repeat, how long the repeats before it are together
  const skippedBefore: number[] = [];
  let skipped = 0;
  for (const { start, end } of repeats) {
    skippedBefore.push(skipped);
    skipped += end - start;
  }
  // A place in a repeat is where the text goes on after it
  const toTextOffset = (offset: number) => {
    const last = repeats.findLastIndex(({ start }) => start < offset);
    if (last === -1) {
      return offset;
    }
    const { start, end } = repeats[last];
    return offset - skippedBefore[last] - (Math.min(offset, end) - start);
  };
  const isCopy = ({ start, end }: Offsets) => indexText.slice(start, end) === indexText.slice(2 * start - end, start);

  return ({ start, end }) => {
    const repeat = repeats.findLast((found) => found.start <= start);
    if (repeat === undefined || start >= repeat.end || !isCopy(repeat)) {
      return { start: toTextOffset(start), end: toTextOffset(end) };
    }
    const length = repeat.end - repeat.start;
    return { start: toTextOffset(start - length), end: toTextOffset(end <= repeat.end ? end - length : end) };
  };
}
