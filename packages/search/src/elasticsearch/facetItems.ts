/** A value of a facet as the sidebar lists it */
export type FacetItem = {
  // The value as the index holds it, which is what a selection filters by
  id: string;
  label: string;
  // The number of results with the value, for the query and the other facets
  count: number;
  children?: FacetItem[];
  // The value as a part of a query, which "add to search" writes in the search bar
  pill?: string;
};

/** The values of a facet that is a list: the first of them, and how many there are */
export type FacetItemList = {
  items: FacetItem[];
  total: number;
};

/** As many values as a list shows; the search field above the facets finds the others */
export const maxListedValues = 100;

type Counted = { value: string; count: number };

/**
 * The values of a facet to list: those whose label has every word of `text`, the selected ones
 * first and then the ones with the most results, `maxListedValues` at most. A value without a
 * label is left out: its record is not in an index, so there is nothing to show but its id.
 * `selected` are listed whatever their number of results, so that they can be unticked.
 */
export function listValues(
  counted: readonly Counted[],
  toItem: (value: string) => Omit<FacetItem, 'id' | 'count'> | undefined,
  { text = '', selected = [] }: { text?: string; selected?: readonly string[] } = {},
): FacetItemList {
  const counts = new Map(counted.map(({ value, count }) => [value, count]));
  const values = [...new Set([...selected, ...counts.keys()])];
  const words = toWords(text);

  const items = values.flatMap((value): FacetItem[] => {
    const item = toItem(value);
    return item && hasWords(item.label, words) ? [{ id: value, count: counts.get(value) ?? 0, ...item }] : [];
  });
  const isSelected = (item: FacetItem) => selected.includes(item.id);
  items.sort((a, b) => Number(isSelected(b)) - Number(isSelected(a)) || b.count - a.count || a.label.localeCompare(b.label));

  return { items: items.slice(0, maxListedValues), total: items.length };
}

/** The items of a tree whose label, or the label of an item below them, has every word of `text` */
export function filterTree(items: readonly FacetItem[], text: string): FacetItem[] {
  const words = toWords(text);
  if (words.length === 0) {
    return [...items];
  }
  return items.flatMap((item): FacetItem[] => {
    if (hasWords(item.label, words)) {
      return [item];
    }
    const children = filterTree(item.children ?? [], text);
    return children.length > 0 ? [{ ...item, children }] : [];
  });
}

/** Whether a text is something to look for: more than spaces */
export const isFilterText = (text: string) => toWords(text).length > 0;

const hasWords = (label: string, words: readonly string[]) => {
  const plain = toPlain(label);
  return words.every((word) => plain.includes(word));
};

const toWords = (text: string) => toPlain(text).split(/\s+/).filter(Boolean);

// Small letters without accents: `e` finds `é`
const toPlain = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
