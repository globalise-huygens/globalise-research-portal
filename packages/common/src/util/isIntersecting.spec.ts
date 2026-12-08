import { describe, it, expect } from 'vitest';
import { isIntersecting } from './isIntersecting';

const container = withBounds(100, 500);

describe('isIntersecting', () => {
  it('is true when the element overlaps the container', () => {
    expect(isIntersecting(withBounds(50, 150), container)).toBe(true);
    expect(isIntersecting(withBounds(450, 550), container)).toBe(true);
  });

  it('is true when the element is taller than the container', () => {
    expect(isIntersecting(withBounds(0, 600), container)).toBe(true);
  });

  it('is false when the element is above or below the container', () => {
    expect(isIntersecting(withBounds(0, 100), container)).toBe(false);
    expect(isIntersecting(withBounds(500, 600), container)).toBe(false);
  });
});

function withBounds(top: number, bottom: number): Element {
  return { getBoundingClientRect: () => ({ top, bottom }) } as Element;
}
