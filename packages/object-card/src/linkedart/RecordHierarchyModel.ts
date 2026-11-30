import { findByPath, type LinkedArtNode } from '@globalise/common';

export type RecordHierarchyNode = {
  key: string;
  record: LinkedArtNode;
  children: RecordHierarchyNode[];
};

export function uniqueRecords(records: LinkedArtNode[]): LinkedArtNode[] {
  const seen = new Set<string>();
  return records.filter((record) => {
    if (!record.id) {
      return true;
    }
    if (seen.has(record.id)) {
      return false;
    }
    seen.add(record.id);
    return true;
  });
}

export function buildRecordHierarchy(
  records: LinkedArtNode[],
): RecordHierarchyNode[] {
  const nodes = uniqueRecords(records).map((record, index): RecordHierarchyNode => ({
    key: record.id ?? `record-${index}`,
    record,
    children: [],
  }));
  const nodesById = new Map(
    nodes.flatMap((node) =>
      node.record.id ? [[node.record.id, node] as const] : [],
    ),
  );
  const parentByNode = new Map<RecordHierarchyNode, RecordHierarchyNode>();

  for (const node of nodes) {
    const parent = findByPath(node.record, ['part_of'])
      .map((parent) => parent.id ? nodesById.get(parent.id) : undefined)
      .find((parent) => parent && parent !== node);
    if (parent && parent !== node) {
      parentByNode.set(node, parent);
    }
  }

  const checked = new Set<RecordHierarchyNode>();
  for (const [node, parent] of parentByNode) {
    const ancestors = new Set([node]);
    let current: RecordHierarchyNode | undefined = parent;
    while (current && !checked.has(current)) {
      if (ancestors.has(current)) {
        parentByNode.delete(current);
        break;
      }
      ancestors.add(current);
      current = parentByNode.get(current);
    }
    for (const ancestor of ancestors) {
      checked.add(ancestor);
    }
  }

  const roots: RecordHierarchyNode[] = [];
  for (const node of nodes) {
    const parent = parentByNode.get(node);
    if (parent) {
      parent.children.push(node);
    } else {
      roots.push(node);
    }
  }
  return roots;
}

export function containsRecord(node: RecordHierarchyNode, uri?: string): boolean {
  return !!uri && (
    node.record.id === uri
    || node.children.some((child) => containsRecord(child, uri))
  );
}
