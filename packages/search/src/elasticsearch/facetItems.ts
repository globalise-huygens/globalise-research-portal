/** A value of a facet as the sidebar lists it */
export type FacetItem = {
  // The value as the index holds it, which is what a selection filters by
  id: string;
  label: string;
  // Another name of the value, when that is the one that has the text that was searched: Batavia
  // for Jakarta
  also?: string;
  // The number of results with the value, for the query and the other facets
  count: number;
  children?: FacetItem[];
  // The row of a level itself, without what is below it: its label is not a name, and is shown as such
  itself?: boolean;
  // Of what is below it only the part that was searched for is here (`filterTree`): the item is
  // more than its rows
  partial?: boolean;
  // The other names of the value, by which a tree is searched
  names?: string[];
  // The value as a part of a query, which "add to search" writes in the search bar. A list gets it
  // from the server, which knows the record of the value; a tree makes it itself (FacetTree)
  pill?: string;
};

/** The values of a facet that is a list: the first of them, and how many there are */
export type FacetItemList = {
  items: FacetItem[];
  total: number;
};

/**
 * As many values as a list holds: it scrolls in its own frame and draws the rows in view, so it
 * can be long. The search field above the facets finds the values beyond these
 */
export const maxListedValues = 1000;

type Counted = { value: string; count: number };

/** The label of a selected value that has none: its record is not in an index */
export const unknownLabel = 'unknown';

// A value as it is listed, with the other names by which it can be found
type Described = Pick<FacetItem, 'label' | 'pill'> & { names?: readonly string[] };

/**
 * The values of a facet to list: those with every word of `text` in their label or in another of
 * their names, the selected ones first and then the ones with the most results,
 * `maxListedValues` at most. A value without a label is left out: its record is not in an
 * index, so there is nothing to show but its id.
 *
 * `selected` are always listed: whatever their number of results, the text and their label. They
 * have to be seen to be unticked, and the list keeps the selection by the values it is given.
 */
export function listValues(
  counted: readonly Counted[],
  describe: (value: string) => Described | undefined,
  { text = '', selected = [] }: { text?: string; selected?: readonly string[] } = {},
): FacetItemList {
  const counts = new Map(counted.map(({ value, count }) => [value, count]));
  const words = toWords(text);
  const byCount = (a: FacetItem, b: FacetItem) => b.count - a.count || a.label.localeCompare(b.label);
  const toItem = (value: string, { label, pill }: Described, also?: string): FacetItem =>
    ({ id: value, label, ...(also && { also }), count: counts.get(value) ?? 0, ...(pill && { pill }) });

  const ticked = [...new Set(selected)]
    .map((value) => toItem(value, describe(value) ?? { label: unknownLabel }))
    .sort(byCount);
  const others = [...counts.keys()]
    .filter((value) => !selected.includes(value))
    .flatMap((value): FacetItem[] => {
      const described = describe(value);
      if (!described) {
        return [];
      }
      if (hasWords(described.label, words)) {
        return [toItem(value, described)];
      }
      const also = described.names?.find((name) => hasWords(name, words));
      return also ? [toItem(value, described, also)] : [];
    })
    .sort(byCount);

  const room = Math.max(maxListedValues - ticked.length, 0);
  return { items: [...ticked, ...others.slice(0, room)], total: ticked.length + others.length };
}

/**
 * The items of a tree that have every word of `text` in their label or in another of their names,
 * with everything below them, and the items above them: those are `partial`, with only what was
 * found below them. An item that was found by another name says which.
 */
export function filterTree(items: readonly FacetItem[], text: string): FacetItem[] {
  const words = toWords(text);
  if (words.length === 0) {
    return [...items];
  }
  return items.flatMap((item): FacetItem[] => {
    if (hasWords(item.label, words)) {
      return [item];
    }
    const also = item.names?.find((name) => hasWords(name, words));
    if (also) {
      return [{ ...item, also }];
    }
    const children = filterTree(item.children ?? [], text);
    return children.length > 0 ? [{ ...item, children, partial: true }] : [];
  });
}

/**
 * The items of a searched tree (`filterTree`) that are there for an item below them: the path to
 * what was found, which a tree opens. An item that has the text itself stays closed.
 */
export function findPathIds(shown: readonly FacetItem[]): string[] {
  return shown.flatMap((item) => (item.partial ? [item.id, ...findPathIds(item.children ?? [])] : []));
}

/** A tree with at most this many items is open at first: it fits on the screen as it is */
export const maxOpenItems = 15;

/**
 * The levels of a tree that are open at first, so that the tree shows what there is without a
 * click. All of them when the tree is small, which it is after a narrow search. And always a
 * level that is the only item of its level: closed it says nothing.
 */
export function findOpenLevels(items: readonly FacetItem[]): string[] {
  if (countItems(items) <= maxOpenItems) {
    return toParentIds(items);
  }
  const only = items.length === 1 && items[0].children?.length ? items[0] : undefined;
  return only ? [only.id, ...findOpenLevels(only.children!)] : [];
}

const countItems = (items: readonly FacetItem[]): number =>
  items.reduce((count, item) => count + 1 + countItems(item.children ?? []), 0);

const toParentIds = (items: readonly FacetItem[]): string[] =>
  items.flatMap((item) => (item.children?.length ? [item.id, ...toParentIds(item.children)] : []));

/** Whether a text is something to look for: more than spaces */
export const isFilterText = (text: string) => toWords(text).length > 0;

/** Whether a label has every word of a text, whatever their capitals and accents: how the filters are searched */
export const hasText = (label: string, text: string) => hasWords(label, toWords(text));

const hasWords = (label: string, words: readonly string[]) => {
  const plain = toPlain(label);
  return words.every((word) => plain.includes(word));
};

const toWords = (text: string) => toPlain(text).split(/\s+/).filter(Boolean);

// Small letters without accents: `e` finds `é`
const toPlain = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
