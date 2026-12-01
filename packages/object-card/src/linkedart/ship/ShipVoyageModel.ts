import { findByPath, type LinkedArtNode } from '@globalise/common';

export type VoyageHierarchyNode = {
  key: string;
  voyage: LinkedArtNode;
  children: VoyageHierarchyNode[];
};

/** Keep repeated references from producing duplicate rows and query observers. */
export function uniqueVoyages(voyages: LinkedArtNode[]): LinkedArtNode[] {
  const seen = new Set<string>();
  return voyages.filter((voyage) => {
    if (!voyage.id) {
      return true;
    }
    if (seen.has(voyage.id)) {
      return false;
    }
    seen.add(voyage.id);
    return true;
  });
}

export function buildVoyageHierarchy(
  voyages: LinkedArtNode[],
): VoyageHierarchyNode[] {
  const nodes = uniqueVoyages(voyages).map((voyage, index): VoyageHierarchyNode => ({
    key: voyage.id ?? `voyage-${index}`,
    voyage,
    children: [],
  }));
  const nodesById = new Map(
    nodes.flatMap((node) =>
      node.voyage.id ? [[node.voyage.id, node] as const] : [],
    ),
  );
  const parentByNode = new Map<VoyageHierarchyNode, VoyageHierarchyNode>();

  for (const node of nodes) {
    const parentId = findByPath(node.voyage, ['part_of']).find(
      (parent) => parent.id,
    )?.id;
    const parent = parentId ? nodesById.get(parentId) : undefined;
    if (parent && parent !== node) {
      parentByNode.set(node, parent);
    }
  }

  const checked = new Set<VoyageHierarchyNode>();
  for (const [node, parent] of parentByNode) {
    const ancestors = new Set([node]);
    let current: VoyageHierarchyNode | undefined = parent;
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

  const roots: VoyageHierarchyNode[] = [];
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
