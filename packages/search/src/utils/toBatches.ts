/**
 * The items in their order, in as few parts as hold `maxSize` each at most. An item that is
 * larger than that is a part of its own.
 */
export function toBatches<T>(items: readonly T[], sizeOf: (item: T) => number, maxSize: number): T[][] {
  const batches: T[][] = [];
  let size = 0;
  for (const item of items) {
    const itemSize = sizeOf(item);
    if (batches.length === 0 || size + itemSize > maxSize) {
      batches.push([]);
      size = 0;
    }
    batches[batches.length - 1].push(item);
    size += itemSize;
  }
  return batches;
}
