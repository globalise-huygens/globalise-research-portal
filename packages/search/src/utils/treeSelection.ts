import type { FacetItem } from '../elasticsearch/facetItems';

/** Whether an item of a tree is ticked, or only some of what is below it */
export type TickState = 'ticked' | 'partly' | 'empty';

export type TreeSelection = {
  stateOf: (id: string) => TickState;
  // The items that are ticked, at every level
  ticked: ReadonlySet<string>;
  // The selected values after a click on an item: everything below it ticked, or unticked when
  // it all was
  toggle: (id: string) => Set<string>;
};

const sameId = (id: string) => id;

/**
 * The ticks of a tree of facet values, kept as the menu of entity tags in the viewer keeps its
 * own: by the items at the ends of the tree. An item above them is ticked when all of those below
 * it are, and partly ticked when some are. So an item that is in the tree in more than one place
 * (`toKey` says which items are the same: a concept with two broader concepts) is ticked in all
 * of them, and the items above it in each place show it.
 *
 * `selected` is what the url holds: as few items as say the same, where an item stands for all
 * that is below it. A selected value that the tree does not have stays selected.
 *
 * A tree that was searched on the server has of some items only a part of what is below them
 * (`partial`). Such an item is more than its rows: it is ticked when it is selected itself, or
 * an item above it, and not when all its rows are.
 */
export function createTreeSelection(
  items: readonly FacetItem[],
  selected: ReadonlySet<string>,
  toKey: (id: string) => string = sameId,
): TreeSelection {
  const byId = new Map<string, FacetItem>();
  const byKey = new Map<string, FacetItem[]>();
  const ends = new Map<FacetItem, string[]>();
  // What is below a partial item and not in the tree: an end of its own, that no row is
  const toRestKey = (item: FacetItem) => `${toKey(item.id)}\u0000rest`;
  // The keys of the items at the ends of the tree below an item, or its own
  const toEnds = (item: FacetItem): string[] => {
    const known = ends.get(item);
    if (known) {
      return known;
    }
    const below = item.children?.length ? [...new Set(item.children.flatMap(toEnds))] : [toKey(item.id)];
    const found = item.partial ? [...below, toRestKey(item)] : below;
    ends.set(item, found);
    return found;
  };
  const index = (item: FacetItem) => {
    byId.set(item.id, item);
    byKey.set(toKey(item.id), [...(byKey.get(toKey(item.id)) ?? []), item]);
    item.children?.forEach(index);
  };
  items.forEach(index);

  const ticked = new Set<string>();
  const unknown: string[] = [];
  for (const value of selected) {
    // A value is an item of the tree, or names one in another way: a concept without the way to it
    const named = byId.has(value) ? [byId.get(value)!] : byKey.get(toKey(value)) ?? [];
    if (named.length === 0) {
      unknown.push(value);
    }
    named.flatMap(toEnds).forEach((key) => ticked.add(key));
  }

  const states = new Map<string, TickState>();
  const setState = (item: FacetItem): TickState => {
    const rows = (item.children ?? []).map(setState);
    const below = item.partial ? [...rows, toEndState(ticked.has(toRestKey(item)))] : rows;
    const state = below.length === 0 ? toEndState(ticked.has(toKey(item.id))) : combine(below);
    states.set(item.id, state);
    return state;
  };
  items.forEach(setState);

  return {
    stateOf: (id) => states.get(id) ?? 'empty',
    ticked: new Set([...states].flatMap(([id, state]) => (state === 'ticked' ? [id] : []))),
    toggle(id) {
      const item = byId.get(id);
      if (!item) {
        return new Set(selected);
      }
      const next = new Set(ticked);
      toEnds(item).forEach((key) => (states.get(id) === 'ticked' ? next.delete(key) : next.add(key)));
      return new Set([...unknown, ...toFewestItems(items, next, toEnds)]);
    },
  };
}

const toEndState = (isTicked: boolean): TickState => (isTicked ? 'ticked' : 'empty');

function combine(below: readonly TickState[]): TickState {
  if (below.every((state) => state === 'ticked')) {
    return 'ticked';
  }
  return below.every((state) => state === 'empty') ? 'empty' : 'partly';
}

// As few items as stand for the ticked ends: the highest items with everything below them
// ticked, the largest first, without the ones that add nothing to those before them (the same
// item in another place)
function toFewestItems(items: readonly FacetItem[], ticked: ReadonlySet<string>, toEnds: (item: FacetItem) => string[]): string[] {
  const whole: FacetItem[] = [];
  const collect = (item: FacetItem) => {
    const ends = toEnds(item);
    if (ends.every((key) => ticked.has(key))) {
      whole.push(item);
    } else if (ends.some((key) => ticked.has(key))) {
      item.children?.forEach(collect);
    }
  };
  items.forEach(collect);

  const said = new Set<string>();
  return [...whole]
    .sort((a, b) => toEnds(b).length - toEnds(a).length)
    .flatMap((item) => {
      const ends = toEnds(item);
      if (ends.every((key) => said.has(key))) {
        return [];
      }
      ends.forEach((key) => said.add(key));
      return [item.id];
    });
}
