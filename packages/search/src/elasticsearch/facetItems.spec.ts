import { describe, expect, it } from 'vitest';
import {
  type FacetItem, filterTree, findOpenLevels, findPathIds, isFilterText, listValues, maxListedValues, maxOpenItems,
} from './facetItems';

const labels: Record<string, string> = { a: 'Amsterdam', b: 'Batavia', c: 'Cirebon', d: 'Curaçao' };
const toItem = (value: string) => (labels[value] ? { label: labels[value] } : undefined);
const counted = [{ value: 'a', count: 5 }, { value: 'b', count: 50 }, { value: 'c', count: 5 }, { value: 'x', count: 500 }];

describe(listValues.name, () => {
  it('lists the values with the most results first, and those with as many by their label', () => {
    expect(listValues(counted, toItem).items).toEqual([
      { id: 'b', label: 'Batavia', count: 50 },
      { id: 'a', label: 'Amsterdam', count: 5 },
      { id: 'c', label: 'Cirebon', count: 5 },
    ]);
  });

  it('leaves out a value without a label, and does not count it', () => {
    expect(listValues(counted, toItem).total).toBe(3);
  });

  it('lists the selected values first, also one without results', () => {
    const { items } = listValues(counted, toItem, { selected: ['d', 'c'] });
    expect(items.map(({ id, count }) => [id, count])).toEqual([['c', 5], ['d', 0], ['b', 50], ['a', 5]]);
  });

  it('keeps what is ticked in the list when a text is searched, and when it has no label', () => {
    const { items, total } = listValues(counted, toItem, { text: 'bata', selected: ['a', 'x'] });
    expect(items.map(({ id, label }) => [id, label])).toEqual([['x', 'unknown'], ['a', 'Amsterdam'], ['b', 'Batavia']]);
    expect(total).toBe(3);
  });

  it('lists the values whose label has every word that is searched, whatever its capitals and accents', () => {
    expect(listValues(counted, toItem, { text: ' BATA ' }).items.map(({ id }) => id)).toEqual(['b']);
    expect(listValues([{ value: 'd', count: 1 }], toItem, { text: 'curacao' }).total).toBe(1);
    expect(listValues(counted, toItem, { text: 'bata zzz' })).toEqual({ items: [], total: 0 });
  });

  it('finds a value by another of its names, and says which', () => {
    const describe = (value: string) => ({ a: { label: 'Jakarta', names: ['Batavia', 'Jacatra'] }, b: { label: 'Banten', names: ['Bantam'] } })[value];
    const places = [{ value: 'a', count: 9 }, { value: 'b', count: 3 }];

    expect(listValues(places, describe, { text: 'batav' }).items).toEqual([{ id: 'a', label: 'Jakarta', also: 'Batavia', count: 9 }]);
    // A label that has the text needs no other name; the names themselves are not sent along
    expect(listValues(places, describe, { text: 'ban' }).items).toEqual([{ id: 'b', label: 'Banten', count: 3 }]);
    expect(listValues(places, describe).items).toEqual([{ id: 'a', label: 'Jakarta', count: 9 }, { id: 'b', label: 'Banten', count: 3 }]);
  });

  it('lists as many values as a list holds at most, and says how many there are', () => {
    const count = maxListedValues + 150;
    const many = Array.from({ length: count }, (_, at) => ({ value: `v${at}`, count: count - at }));
    const { items, total } = listValues(many, (value) => ({ label: value }));
    expect(items).toHaveLength(maxListedValues);
    expect(items[0].id).toBe('v0');
    expect(total).toBe(count);
  });

  it('gives a value what "add to search" writes for it', () => {
    expect(listValues([{ value: 'a', count: 1 }], () => ({ label: 'Amsterdam', pill: 'place:Amsterdam' })).items[0].pill).toBe('place:Amsterdam');
  });
});

describe(filterTree.name, () => {
  const item = (label: string, children: FacetItem[] = []): FacetItem => ({ id: label, label, count: 1, children });
  const tree = [
    item('Heren Zeventien', [item('Ingekomen stukken', [item('Batavia 1684')]), item('Resoluties')]),
    item('Kamer Zeeland', [item('Kopieboeken')]),
  ];

  it('keeps an item with the text, with everything below it', () => {
    expect(filterTree(tree, 'zeeland')).toEqual([tree[1]]);
  });

  it('keeps the path to an item with the text, without the items next to it', () => {
    // An item that is there for what is below it has only a part of that, and says so
    const partly = (label: string, children: FacetItem[]): FacetItem => ({ ...item(label, children), partial: true });
    expect(filterTree(tree, 'batavia')).toEqual([
      partly('Heren Zeventien', [partly('Ingekomen stukken', [item('Batavia 1684')])]),
    ]);
  });

  it('finds an item by another of its names, and says which', () => {
    const concepts = [{ id: 'a', label: 'By activity', count: 2, children: [{ id: 'a|b', label: 'soldier', count: 2, names: ['soldaat', 'zoldaat'] }] }];

    const found = filterTree(concepts, 'soldaat');

    expect(found[0].children).toEqual([{ id: 'a|b', label: 'soldier', count: 2, names: ['soldaat', 'zoldaat'], also: 'soldaat' }]);
    // The level that was found by another name is where the open levels end
    expect(findPathIds(found)).toEqual(['a']);
  });

  it('keeps nothing when no item has the text, and everything without a text', () => {
    expect(filterTree(tree, 'ceylon')).toEqual([]);
    expect(filterTree(tree, '  ')).toEqual(tree);
  });
});

describe(findPathIds.name, () => {
  const item = (label: string, children: FacetItem[] = []): FacetItem => ({ id: label, label, count: 1, children });
  const tree = [
    item('Heren Zeventien', [item('Ingekomen stukken', [item('Batavia 1684')]), item('Resoluties')]),
    item('Kamer Zeeland', [item('Kopieboeken')]),
  ];

  it('gives the path to what was found, which a searched tree opens', () => {
    expect(findPathIds(filterTree(tree, 'batavia'))).toEqual(['Heren Zeventien', 'Ingekomen stukken']);
  });

  it('leaves an item that has the text itself closed, with what is below it', () => {
    expect(findPathIds(filterTree(tree, 'zeeland'))).toEqual([]);
  });

  it('opens nothing in a tree that was not searched', () => {
    expect(findPathIds(filterTree(tree, ' '))).toEqual([]);
  });
});

describe(findOpenLevels.name, () => {
  const item = (id: string, children: FacetItem[] = []): FacetItem => ({ id, label: id, count: 1, children });
  const many = (parent: string, length: number) => Array.from({ length }, (_, at) => item(`${parent}|${at}`));

  it('opens every level of a small tree, which fits on the screen as it is', () => {
    const tree = [item('a', [item('a|b', [item('a|b|c')]), item('a|d')]), item('e')];
    expect(findOpenLevels(tree)).toEqual(['a', 'a|b']);
  });

  it('leaves a large tree closed', () => {
    expect(findOpenLevels([item('a', many('a', maxOpenItems)), item('b', many('b', 3))])).toEqual([]);
  });

  it('opens a level that is the only one of its level, down to the first level with a choice', () => {
    const tree = [item('types', [item('types|watercraft', many('types|watercraft', maxOpenItems))])];
    expect(findOpenLevels(tree)).toEqual(['types', 'types|watercraft']);
  });
});

describe('isFilterText', () => {
  it('is a text with more than spaces', () => {
    expect(isFilterText('  ')).toBe(false);
    expect(isFilterText(' a')).toBe(true);
  });
});
