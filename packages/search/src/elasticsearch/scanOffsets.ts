import type { TextRangeMapping } from './calculateHtrOffsets';

/**
 * The lines of the offset database for a document, counted through the document. The database
 * should count on from scan to scan. For the documents of some inventory numbers (1597 to 2038,
 * roughly) it counts every scan from 0, and for some others it stops counting on after a few
 * scans. The lines of those scans are then on top of each other, and what is after the longest
 * of them is on no scan at all. A scan that starts before the end of the scan before it was
 * counted from where that scan was counted from: it is placed after that scan, with one character
 * in between, as the database has it where it does count on. Lines that count through the
 * document are given as they are.
 *
 * @param lines in the order of the text, as the database gives them
 */
export function countThroughDocument(lines: TextRangeMapping[]): TextRangeMapping[] {
  const scans = Map.groupBy(lines, (line) => line.canvasId);
  // Where the database counts a scan from, where the scan before ends in the database, and where it ends in the document
  let countedFrom = 0;
  let endBefore: number | undefined;
  let rightEndBefore = 0;
  let isChanged = false;

  const counted = [...scans.keys()].sort().flatMap((canvasId) => {
    const scan = scans.get(canvasId)!;
    if (endBefore !== undefined && scan[0].normalizedFrom >= endBefore) {
      countedFrom = endBefore + 1;
    }
    const shift = endBefore === undefined ? 0 : rightEndBefore + 1 - countedFrom;
    endBefore = scan.at(-1)!.normalizedTo;
    rightEndBefore = endBefore + shift;
    isChanged ||= shift !== 0;
    return scan.map((line) => ({ ...line, normalizedFrom: line.normalizedFrom + shift, normalizedTo: line.normalizedTo + shift }));
  });
  return isChanged ? counted : lines;
}
