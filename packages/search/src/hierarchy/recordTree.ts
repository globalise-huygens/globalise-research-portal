import { type FacetItem, type FacetItemList, filterTree, maxListedValues } from '../elasticsearch/facetItems';
import { pathSeparator } from '../fields/facets';
import { toLastLevel, toLevels, toOwnId, toOwnLabel, toParentPath, toTreeLevel } from './paths';

/** How a level is shown: its label, the other names of its record, and what "add to search" writes for it */
type ShownLevel = Pick<FacetItem, 'label' | 'pill'> & { names?: readonly string[] };

type TreeOptions = {
  // By the id of a level: the last part of its way. Without an answer the level has no label
  describe: (id: string) => ShownLevel | undefined;
  // The number of results that have a level itself as a value, by its way: such a level gets a row
  // for itself, the first of the rows below it
  own?: ReadonlyMap<string, number>;
  // Only the levels with levels below them: for values that are the results themselves
  onlyParents?: boolean;
};

/**
 * The tree of a facet from the ways of an index: `counted` has the number of results at or below
 * each level, by the way to it. The id of an item is its way, so a record with two ways to it is
 * in the tree twice, with the same number. Each level has its items with the most results first.
 *
 * A level without a label, whose record is not in an index, is left out when nothing below it has
 * one either; otherwise it is shown by its id.
 *
 * A level that is a value itself has more than the levels below it: the results with just that
 * level. With `own` those are a row of their own. The rows below a level are then together what
 * the level is, which is what the ticks of a tree say: a level is ticked when every row below it is.
 */
export function buildRecordTree(counted: ReadonlyMap<string, number>, { describe, own, onlyParents }: TreeOptions): FacetItem[] {
  const parents = new Set([...counted.keys()].flatMap((path) => toParentPath(path) ?? []));
  const roots: FacetItem[] = [];
  const byPath = new Map<string, FacetItem>();

  // The item of a level, under the item of the level above it
  const toItem = (path: string): FacetItem => {
    const known = byPath.get(path);
    if (known) {
      return known;
    }
    const id = toLastLevel(path);
    const { label = '', pill, names } = describe(id) ?? {};
    const item: FacetItem = { id: path, label, count: counted.get(path) ?? 0, children: [], ...(pill && { pill }), ...(names && { names: [...names] }) };
    byPath.set(path, item);
    const above = toParentPath(path);
    (above === undefined ? roots : toItem(above).children!).push(item);
    return item;
  };
  [...counted.keys()].filter((path) => !onlyParents || parents.has(path)).forEach(toItem);

  const shown = withLabels(roots);
  sortLevels(shown);
  if (own) {
    addOwnRows(shown, own);
  }
  return shown;
}

// The items with a label, or with one below them: those are shown by their id
function withLabels(items: FacetItem[]): FacetItem[] {
  return items.flatMap((item): FacetItem[] => {
    const children = withLabels(item.children ?? []);
    if (!item.label && children.length === 0) {
      return [];
    }
    return [{ ...item, label: item.label || toLastLevel(item.id), children }];
  });
}

function sortLevels(items: FacetItem[]) {
  items.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  items.forEach((item) => sortLevels(item.children ?? []));
}

// The row of a level itself has no pill: a pill of a record is also everything below it
function addOwnRows(items: FacetItem[], own: ReadonlyMap<string, number>) {
  for (const item of items) {
    const below = item.children ?? [];
    addOwnRows(below, own);
    const count = below.length > 0 ? own.get(item.id) : undefined;
    if (count !== undefined) {
      below.unshift({ id: toOwnId(item.id), label: toOwnLabel(item.label), count });
    }
  }
}

/**
 * The ways with the selected values of a tree in them: a ticked level stays in the tree when the
 * search has no results for it, with every level above it.
 */
export function withSelected(counted: ReadonlyMap<string, number>, selected: readonly string[]): Map<string, number> {
  const all = new Map(counted);
  for (const value of selected) {
    const levels = toLevels(toTreeLevel(value).path);
    levels.forEach((_, depth) => {
      const path = levels.slice(0, depth + 1).join(pathSeparator);
      all.set(path, all.get(path) ?? 0);
    });
  }
  return all;
}

/**
 * The first level of a tree as a list: the items with every word of `text` in their label or in
 * another of their names, or with such an item below them. The ones with a selected value in them
 * first, whether they have the text or not: they have to be seen to be unticked. Then the ones
 * with the most results, `maxListedValues` at most. The other names were to search by, and are
 * not in the answer.
 */
export function listTree(
  tree: readonly FacetItem[],
  { text = '', selected = [] }: { text?: string; selected?: readonly string[] } = {},
): FacetItemList {
  const found = new Map(filterTree(tree, text).map((item) => [item.id, item]));
  const tickedTops = new Set(selected.map((value) => toLevels(value)[0]));
  const ticked = tree.filter((item) => tickedTops.has(item.id)).map((item) => found.get(item.id) ?? item);
  const others = [...found.values()].filter((item) => !tickedTops.has(item.id));
  const room = Math.max(maxListedValues - ticked.length, 0);
  return { items: [...ticked, ...others.slice(0, room)].map(withoutNames), total: ticked.length + others.length };
}

function withoutNames({ names: _names, children, ...item }: FacetItem): FacetItem {
  return children ? { ...item, children: children.map(withoutNames) } : item;
}
