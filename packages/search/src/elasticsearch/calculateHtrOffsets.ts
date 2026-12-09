import type { CanvasId } from '@globalise/common/document';
import type { Offsets } from '@knaw-huc/faceted-search-react';

export type TextRangeMapping = {
  normalizedFrom: number;
  normalizedTo: number;
  canvasId: CanvasId;
  htrPageOffset: number;
};

export type PageOffsets = Offsets & {
  canvasId: CanvasId;
};

/**
 * To map a normalized range to htr, we need all normalized->htr mappings that overlap with it:
 * - mapping.start before range.end;
 * - mapping.end after range.start.
 *
 * Ranges and mappings are both sorted:
 * - ranges are in text order;
 * - mappings are by normalizedFrom.
 *
 * So while looping and mapping the ranges to their new offsets,
 * the first relevant mapping of the next range should either stay the same
 * or come after the first relevant mapping of the previous range.
 */
export function calculateHtrOffsets(
  ranges: Offsets[],
  docMappings: TextRangeMapping[],
): PageOffsets[][] {
  let currentMappingIndex = 0;
  return ranges.map((range) => {
    while (docMappings[currentMappingIndex]?.normalizedTo <= range.start) {
      currentMappingIndex++;
    }
    const rangeMappings: TextRangeMapping[] = [];
    for (
      let index = currentMappingIndex;
      docMappings[index]?.normalizedFrom < range.end;
      index++
    ) {
      rangeMappings.push(docMappings[index]);
    }
    return rangeMappings
      .filter((mapping) => isOverlapping(range, mapping))
      .map((mapping) => toHtrPageOffsets(range, mapping));
  });
}

/**
 * Do the (normalized) {@link range} offsets have any overlap
 * with the normalized {@link mapping} offsets?
 */
function isOverlapping(
  range: Offsets,
  mapping: TextRangeMapping,
): boolean {
  return mapping.normalizedFrom < range.end
    && range.start < mapping.normalizedTo;
}

/**
 * Shift that part of a range that falls within the mapping
 */
function toHtrPageOffsets(
  range: Offsets,
  mapping: TextRangeMapping,
): PageOffsets {
  const htrShift = mapping.htrPageOffset - mapping.normalizedFrom;

  // The shift only applies within the mapping, so crop the range when overflowing:
  const normalizedStart = Math.max(range.start, mapping.normalizedFrom);
  const normalizedEnd = Math.min(range.end, mapping.normalizedTo);

  return {
    canvasId: mapping.canvasId,
    start: normalizedStart + htrShift,
    end: normalizedEnd + htrShift,
  };
}
