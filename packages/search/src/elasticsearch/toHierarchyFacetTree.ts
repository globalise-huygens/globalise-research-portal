import { AggregationsStringTermsBucket } from '@elastic/elasticsearch/lib/api/types';
import { type HierarchyFacetItem } from './hierarchyFacetItems.server';

const separator = '|';

export function toHierarchyFacetTree(
  buckets: AggregationsStringTermsBucket[],
  getLabels: (id: string) => string[],
) {
  const itemsByPath = new Map<string, HierarchyFacetItem>();
  const tree = buckets
    .reduce<HierarchyFacetItem[]>((tree, bucket) => {
      (bucket.key as string).split(separator).reduce((children, id, idx, parts) => {
        const path = parts.slice(0, idx + 1).join(separator);
        let item = itemsByPath.get(path);
        if (!item) {
          const label = getLabels(id).join(' ').trim();
          item = {
            id: path,
            label: label.length > 0 ? label : id,
            count: 0,
            children: [],
          };
          children.push(item);
          itemsByPath.set(path, item);
        }

        if (idx === parts.length - 1) {
          item.count = bucket.doc_count;
        }

        return item.children ?? [];
      }, tree);

      return tree;
    }, []);

  countMissing(tree);
  return tree;
}

function countMissing(items: HierarchyFacetItem[]) {
  for (const item of items) {
    if (item.children && item.children.length > 0) {
      countMissing(item.children);
      if (item.count === 0) {
        item.count = item.children.reduce((sum, child) => sum + child.count, 0);
      }
    }
  }
}
