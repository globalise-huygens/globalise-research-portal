import { describe, expect, it } from 'vitest';
import { findInNextLine } from './lines';

// Three lines: four items, two items that start further in, and one
const boxes = [
  { left: 100, top: 0 }, { left: 180, top: 0 }, { left: 260, top: 1 }, { left: 340, top: 0 },
  { left: 100, top: 30 }, { left: 250, top: 31 },
  { left: 100, top: 60 },
];

describe(findInNextLine.name, () => {
  it('finds the item of the next line that starts nearest', () => {
    expect(findInNextLine(boxes, 0, 'down')).toBe(4);
    expect(findInNextLine(boxes, 2, 'down')).toBe(5);
    expect(findInNextLine(boxes, 3, 'down')).toBe(5);
    expect(findInNextLine(boxes, 5, 'down')).toBe(6);
  });

  it('finds the item of the line before', () => {
    expect(findInNextLine(boxes, 6, 'up')).toBe(4);
    expect(findInNextLine(boxes, 5, 'up')).toBe(2);
  });

  it('finds none above the first line or below the last', () => {
    expect(findInNextLine(boxes, 1, 'up')).toBeUndefined();
    expect(findInNextLine(boxes, 6, 'down')).toBeUndefined();
  });
});
