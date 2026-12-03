import { describe, expect, it } from 'vitest';
import { toStickyTop } from './useStaysInView';

describe(toStickyTop.name, () => {
  it('keeps a column that fits in the view at its top', () => {
    expect(toStickyTop(800, 300)).toBe(0);
    expect(toStickyTop(800, 800)).toBe(0);
  });

  it('lets a longer column scroll to its end, and keeps that at the bottom of the view', () => {
    expect(toStickyTop(800, 1900)).toBe(-1100);
  });
});
