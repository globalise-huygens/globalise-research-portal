import type { FacetItem } from '../elasticsearch/facetItems';
import { pathSeparator } from '../fields/facets';
import type { ConceptHierarchy } from './conceptHierarchy';
import { toThesaurusId } from './thesaurusRecords';
import { thesaurusBase } from '@globalise/common/uri';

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
  const all = [...values];
  const paths: string[][] = [];
  const groups = new Map<string, Set<string>>();
  for (const value of all) {
    const ways = hierarchy.pathsTo(value, fromSchemes);
    for (const way of ways.length > 0 ? ways : [[value]]) {
      paths.push(way);
      // Every level above the value has the value below it
      way.slice(0, -1).forEach((level) => groups.set(level, (groups.get(level) ?? new Set([level])).add(value)));
    }
  }
  // A scheme also has the values that are in it but hang below the top of another scheme: its
  // filter finds those too (`withNarrower`), so they count
  for (const [level, members] of groups) {
    if (hierarchy.hasScheme(level)) {
      const inScheme = hierarchy.withNarrower(level);
      all.filter((value) => inScheme.has(value)).forEach((value) => members.add(value));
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
  // The number of results of a level itself, when it is a value of the field. Such a level gets a
  // row for itself among the levels below it (`toOwnId`)
  countOwn?: (id: string) => number | undefined;
};

/**
 * The tree of a facet from the ways to its values. The id of an item is its way, as the ids of the
 * archive tree are: a concept with two broader concepts is in the tree twice, with the same count.
 * Each level has its items with the most results first.
 *
 * A level that is a value itself has more than the levels below it: the records with just that
 * concept. With `countOwn` those are a row of their own, the first below the level. The rows
 * below a level are then together what the level is, which is what the ticks of a tree say: a
 * level is ticked when every row below it is.
 */
export function buildConceptTree(paths: readonly string[][], { count, describe, onlyGroups, countOwn }: TreeOptions): FacetItem[] {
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
  sortLevels(roots);
  if (countOwn) {
    addOwnRows(roots, countOwn);
  }
  return roots;
}

function sortLevels(items: FacetItem[]) {
  items.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  items.forEach((item) => sortLevels(item.children ?? []));
}

function addOwnRows(items: FacetItem[], countOwn: (id: string) => number | undefined) {
  for (const item of items) {
    const below = item.children ?? [];
    const own = below.length > 0 ? countOwn(toLastLevel(item.id)) : undefined;
    addOwnRows(below, countOwn);
    if (own !== undefined) {
      below.unshift({ id: toOwnId(item.id), label: toOwnLabel(item.label), count: own });
    }
  }
}

/** The id of the concept or scheme of a value of a tree: the last level of its way */
export function toLastLevel(path: string): string {
  return path.slice(path.lastIndexOf(pathSeparator) + 1);
}

/** The id of the row of a level itself, without what is below it: its way with nothing after it, `a|b|` */
export const toOwnId = (path: string) => `${path}${pathSeparator}`;

/** The label of the row of a level itself: "steward itself", next to the kinds of steward */
export const toOwnLabel = (label: string) => `${label} itself`;

/**
 * What a row of a tree of concepts is, wherever it is in the tree: its concept, or that concept
 * itself. A concept with two broader concepts has two rows, which are ticked together
 */
export function toRowKey(path: string): string {
  const isOwn = path.endsWith(pathSeparator);
  const concept = toLastLevel(isOwn ? path.slice(0, -pathSeparator.length) : path);
  return isOwn ? toOwnId(concept) : concept;
}

/** The address of the record of the concept or scheme of a row, which its card is read from */
export const toConceptUri = (path: string) => `${thesaurusBase}${toTreeLevel(path).id}`;

/** What a value of a tree of concepts stands for: a concept or scheme, by its id in the thesaurus */
export type TreeLevel = {
  id: string;
  // The concept without the concepts below it: the value is the row of a level itself
  itself: boolean;
};

/** The level that a value of a tree of concepts stands for. A value is the way to a row, or just a concept */
export function toTreeLevel(value: string): TreeLevel {
  const itself = value.endsWith(pathSeparator);
  return { id: toThesaurusId(toLastLevel(itself ? value.slice(0, -pathSeparator.length) : value)), itself };
}
