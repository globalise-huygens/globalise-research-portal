import { gunzipSync } from 'node:zlib';
import { idBase, parseDocumentName } from '@globalise/common/uri';
import type { Offsets } from '@knaw-huc/faceted-search-react';
import type { TextRangeMapping } from './calculateHtrOffsets';
import { endsWithLines, findCopyAtEnd, findRepeatsWithin, fitLines, skipRepeats, withoutRepeats, type ToTextRange } from './repeatedText';
import { createTimedCache, oneHour } from './timedCache';

// The text of an inventory number is a megabyte or two. A page of results has the documents of up
// to ten of them, so that many are kept, and the next page asks again
const cached = createTimedCache({ maxAge: oneHour, maxEntries: 12, maxKeyLength: 20 });
// The scans and the highlights are shown without the correction rather than late
const timeout = 5000;
// A data server that does not answer is not asked again for a while: every snippet would wait for it
const retryAfter = 60_000;
let unavailableUntil = 0;
const gzipStart = [0x1f, 0x8b];
const notFound = 404;
// The lines of the offset database fit a text that is right, but for a line here and there
const rightFit = 0.98;
// Less than this is no text that the offset database counts in
const leastFit = 0.9;

/**
 * Where the parts of the text of a document in the index are in the document itself. The index
 * repeats text where annotations overlap, in tables and at the end of a document
 * (repeatedText.ts), and the offset database counts in the text without the repeats. The copy at
 * the end is found in the text itself. The other repeats are found with the text of the inventory
 * number on the data server, and `mappings`, the lines of the offset database, say whether they
 * are right: its lines end between the words of the text that it counts in, and where that text
 * ends. A text that fits as it is needs no correction. Without the text of the inventory number,
 * or when it does not make the lines fit, the places are taken as the index has them: right up
 * to the first repeat.
 *
 * @returns the function that gives those places, and the copy at the end of the text, if any
 */
export async function findTextRanges(documentName: string, indexText: string, mappings: readonly TextRangeMapping[]): Promise<TextRanges> {
  const copyAtEnd = findCopyAtEnd(indexText, mappings.at(-1)?.normalizedTo ?? indexText.length);
  return { toTextRange: await findToTextRange(documentName, indexText, mappings, copyAtEnd), copyAtEnd };
}

export type TextRanges = {
  toTextRange: ToTextRange;
  copyAtEnd?: Offsets;
};

async function findToTextRange(
  documentName: string,
  indexText: string,
  mappings: readonly TextRangeMapping[],
  copyAtEnd: Offsets | undefined,
): Promise<ToTextRange> {
  const inventory = parseDocumentName(documentName)?.inventory;
  const linesEnd = mappings.at(-1)?.normalizedTo ?? indexText.length;
  const atEnd = copyAtEnd ? [copyAtEnd] : [];
  const text = indexText.slice(0, copyAtEnd?.start);
  const fit = fitLines(text, mappings);
  const isWhole = endsWithLines(text, linesEnd);
  if (!inventory || (fit >= rightFit && isWhole) || Date.now() < unavailableUntil) {
    return skipRepeats(indexText, atEnd);
  }
  try {
    const inventoryText = await cached(inventory, () => fetchInventoryText(inventory));
    const repeats = findRepeatsWithin(text, inventoryText, (found) => {
      const without = withoutRepeats(text, found);
      const fitWithout = fitLines(without, mappings);
      // Better lines, or the same lines and no more text after the last of them
      return fitWithout >= leastFit && (fitWithout > fit || (fitWithout === fit && !isWhole && endsWithLines(without, linesEnd)));
    });
    return skipRepeats(indexText, [...repeats ?? [], ...atEnd]);
  } catch (error) {
    unavailableUntil = Date.now() + retryAfter;
    console.warn(`The text of inventory ${inventory} is unavailable: hits are placed as the index has them, for a minute.`, error);
    return skipRepeats(indexText, atEnd);
  }
}

// The text of an inventory number, or no text for one that the data server does not have
async function fetchInventoryText(inventory: string): Promise<string> {
  const response = await fetch(`${idBase}/inventory:${inventory}.txt`, { signal: AbortSignal.timeout(timeout) });
  if (response.status === notFound) {
    return '';
  }
  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}`);
  }
  const body = Buffer.from(await response.arrayBuffer());
  // Some of these files are stored zipped, without saying so
  const isZipped = gzipStart.every((byte, at) => body[at] === byte);
  return (isZipped ? gunzipSync(body) : body).toString('utf8');
}
