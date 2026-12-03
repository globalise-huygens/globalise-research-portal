import { describe, expect, it } from 'vitest';
import { toStickyTop } from './useStaysInView';

describe(toStickyTop.name, () => {
  it('keeps a column that fits in the view at its top, however far the page scrolls', () => {
    expect(toStickyTop(0, 500, 800, 300)).toBe(0);
    expect(toStickyTop(0, -500, 800, 800)).toBe(0);
  });

  it('lets a longer column move up with the page until its end is at the bottom of the view', () => {
    // 1,900 high in a view of 800: 1,100 of it is below the view
    expect(toStickyTop(0, 400, 800, 1900)).toBe(-400);
    expect(toStickyTop(-400, 2000, 800, 1900)).toBe(-1100);
    expect(toStickyTop(-1100, 300, 800, 1900)).toBe(-1100);
  });

  it('brings the top of a longer column back when the page scrolls up', () => {
    expect(toStickyTop(-1100, -300, 800, 1900)).toBe(-800);
    expect(toStickyTop(-800, -5000, 800, 1900)).toBe(0);
  });

  it('keeps a column where it is when it grows or shrinks, as far as that is in view', () => {
    // At the top of the view, and now longer than the view: still at the top
    expect(toStickyTop(0, 0, 800, 2400)).toBe(0);
    // Its end was in view, and it is shorter now: its end is still in view
    expect(toStickyTop(-1100, 0, 800, 1500)).toBe(-700);
    expect(toStickyTop(-1100, 0, 800, 600)).toBe(0);
  });
});
