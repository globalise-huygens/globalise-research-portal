import { describe, it, expect } from 'vitest';
import { isContained } from './isContained';

const container = withBounds(100, 500);

describe('isContained', () => {
  it('is true when the element fits within the container', () => {
    expect(isContained(withBounds(200, 300), container)).toBe(true);
  });

  it('is false when the element sticks out above or below the container', () => {
    expect(isContained(withBounds(50, 150), container)).toBe(false);
    expect(isContained(withBounds(450, 550), container)).toBe(false);
  });

  it('is false when the element is hidden behind the top inset', () => {
    expect(isContained(withBounds(120, 200), container, 40)).toBe(false);
  });
});

function withBounds(top: number, bottom: number): Element {
  return { getBoundingClientRect: () => ({ top, bottom }) } as Element;
}
