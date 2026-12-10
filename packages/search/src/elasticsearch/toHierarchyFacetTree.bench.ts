import { describe, test } from 'vitest';
import { toHierarchyFacetTree } from './hierarchyFacetItems.server';

const archiveLikeBuckets = Array.from({ length: 3000 }, (_, i) => ({
  key: `deel|series|inventory${i % 1500}|scan${i}`,
  doc_count: 1,
}));

describe(toHierarchyFacetTree.name, () => {
  test('building a tree of 3000 buckets with 1500 siblings on one level', async ({ bench }) => {
    await bench('archiveLikeBuckets', () => {
      toHierarchyFacetTree(archiveLikeBuckets, () => []);
    }).run();
  });
});
