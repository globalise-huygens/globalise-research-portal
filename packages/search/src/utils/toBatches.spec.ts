import { describe, expect, it } from 'vitest';
import { toBatches } from './toBatches';

describe(toBatches.name, () => {
  const sizeOf = (item: string) => item.length;

  it('fills each part up to the size, in the order of the items', () => {
    expect(toBatches(['aa', 'bb', 'c', 'dddd', 'e'], sizeOf, 5)).toEqual([['aa', 'bb', 'c'], ['dddd', 'e']]);
  });

  it('gives an item that is larger than the size a part of its own', () => {
    expect(toBatches(['a', 'bbbbbbb', 'c'], sizeOf, 3)).toEqual([['a'], ['bbbbbbb'], ['c']]);
  });

  it('has no parts without items', () => {
    expect(toBatches([], sizeOf, 3)).toEqual([]);
  });
});
