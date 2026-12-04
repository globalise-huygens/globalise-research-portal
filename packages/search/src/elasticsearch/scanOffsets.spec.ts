import { describe, expect, it } from 'vitest';
import { createCanvasId } from '@globalise/common/uri';
import type { TextRangeMapping } from './calculateHtrOffsets';
import { countThroughDocument } from './scanOffsets';

const scan = (page: string) => createCanvasId({ inventory: '2035', page });
const line = (page: string, normalizedFrom: number, normalizedTo: number, htrPageOffset = normalizedFrom): TextRangeMapping =>
  ({ canvasId: scan(page), normalizedFrom, normalizedTo, htrPageOffset });

describe(countThroughDocument.name, () => {
  it('leaves lines that count through the document as they are', () => {
    const lines = [line('0275', 1, 48), line('0275', 50, 83), line('0276', 85, 120), line('0277', 121, 150)];

    expect(countThroughDocument(lines)).toBe(lines);
    expect(countThroughDocument([])).toEqual([]);
  });

  it('places each scan after the one before, where every scan starts at 0 again', () => {
    // As the database has NL-HaNA_1.04.02_2035_0275-0276: the lines of two scans, in the order of their offsets
    const lines = [line('0275', 1, 48, 5), line('0276', 1, 48, 0), line('0275', 50, 83, 53), line('0276', 50, 96, 48), line('0275', 84, 120, 87)];

    expect(countThroughDocument(lines)).toEqual([
      line('0275', 1, 48, 5), line('0275', 50, 83, 53), line('0275', 84, 120, 87),
      line('0276', 122, 169, 0), line('0276', 171, 217, 48),
    ]);
  });

  it('goes on where the database stops counting on after a few scans', () => {
    // As the database has NL-HaNA_1.04.02_1650_0284-0293: from the third scan, each starts where the third does
    const lines = [line('0284', 1, 30), line('0285', 32, 60), line('0286', 62, 90), line('0287', 62, 80), line('0288', 61, 100)];

    expect(countThroughDocument(lines).map(({ normalizedFrom, normalizedTo }) => [normalizedFrom, normalizedTo]))
      .toEqual([[1, 30], [32, 60], [62, 90], [92, 110], [111, 150]]);
  });

  it('places a third scan after the second, also when the second is the longest', () => {
    const lines = [line('0001', 0, 10), line('0002', 0, 40), line('0003', 0, 20), line('0002', 41, 90)];

    expect(countThroughDocument(lines).map(({ normalizedFrom, normalizedTo }) => [normalizedFrom, normalizedTo]))
      .toEqual([[0, 10], [11, 51], [52, 101], [102, 122]]);
  });
});
