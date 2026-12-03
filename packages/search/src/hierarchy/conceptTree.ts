import type { FacetItem } from '../elasticsearch/facetItems';
import { pathSeparator } from '../fields/facets';
import type { ConceptHierarchy } from './conceptHierarchy';

/** The concepts of a tree: the ways to them, and per level the values that are at or below it */
export type GroupedConcepts = {
  paths: string[][];
  // By the id of a concept or scheme with values below it: those values, and itself when it is one
  groups: Map<string, Set<string>>;
};

/**
 * Puts the values of a field in the hierarchy of the thesaurus: each value under every way that
 * leads to it. A value that the thesaurus does not know is a level of its own.
 * `fromSchemes`: the concept schemes are the first level.
 */
export function groupConcepts(hierarchy: ConceptHierarchy, values: Iterable<string>, fromSchemes = false): GroupedConcepts {
  const paths: string[][] = [];
  const groups = new Map<string, Set<string>>();
  for (const value of values) {
    const ways = hierarchy.pathsTo(value, fromSchemes);
    for (const way of ways.length > 0 ? ways : [[value]]) {
      paths.push(way);
      // Every level above the value has the value below it
      way.slice(0, -1).forEach((level) => groups.set(level, (groups.get(level) ?? new Set([level])).add(value)));
    }
  }
  return { paths, groups };
}

type TreeOptions = {
  // The number of results at or below a level
  count: (id: string) => number;
  // The label of a concept or scheme, and its other names. Without a label a value is left out
  describe: (id: string) => Pick<FacetItem, 'label' | 'names'> | undefined;
  // Only the levels with values below them: for values that are the results themselves
  onlyGroups?: ReadonlySet<string>;
};

/**
 * The tree of a facet from the ways to its values. The id of an item is its way, as the ids of the
 * archive tree are: a concept with two broader concepts is in the tree twice, with the same count.
 * Each level has its items with the most results first.
 */
export function buildConceptTree(paths: readonly string[][], { count, describe, onlyGroups }: TreeOptions): FacetItem[] {
  const roots: FacetItem[] = [];
  const byId = new Map<string, FacetItem>();

  for (const path of paths) {
    const levels = onlyGroups ? path.filter((level) => onlyGroups.has(level)) : path;
    // A way to a value without a label is left out: there is nothing to show but an id
    if (!onlyGroups && !describe(path[path.length - 1])) {
      continue;
    }
    let siblings = roots;
    levels.forEach((level, depth) => {
      const id = levels.slice(0, depth + 1).join(pathSeparator);
      let item = byId.get(id);
      if (!item) {
        item = { id, label: level, ...describe(level), count: count(level), children: [] };
        byId.set(id, item);
        siblings.push(item);
      }
      siblings = item.children!;
    });
  }
  return sortLevels(roots);
}

function sortLevels(items: FacetItem[]): FacetItem[] {
  items.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  items.forEach((item) => sortLevels(item.children ?? []));
  return items;
}

/** The id of the concept or scheme of a value of a tree: the last level of its way */
export function toLastLevel(path: string): string {
  return path.slice(path.lastIndexOf(pathSeparator) + 1);
}
