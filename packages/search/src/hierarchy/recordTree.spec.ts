import { describe, expect, it } from 'vitest';
import { type FacetItem, maxListedValues } from '../elasticsearch/facetItems';
import { buildRecordTree, listTree, withSelected } from './recordTree';

const labels: Record<string, string> = {
  'c:trade': 'commerce', 'c:merchant': 'merchant', 'c:chief': 'chief merchant', 'c:rank': 'rank', 'c:clerk': 'clerk',
};
const describeLevel = (id: string) => (labels[id] ? { label: labels[id] } : undefined);

// The index counts every start of a way: what is at a level or below it
const counted = new Map([
  ['c:trade', 10], ['c:trade|c:merchant', 8], ['c:trade|c:merchant|c:chief', 3], ['c:trade|c:clerk', 2],
  ['c:rank', 5], ['c:rank|c:chief', 3],
]);

// A tree as its labels, each with its number and what is below it
const outline = (items: readonly FacetItem[]): unknown[] =>
  items.map(({ label, count, children }) => (children?.length ? [label, count, outline(children)] : [label, count]));

describe(buildRecordTree.name, () => {
  it('puts every level under the level above it, with the most results first', () => {
    expect(outline(buildRecordTree(counted, { describe: describeLevel }))).toEqual([
      ['commerce', 10, [['merchant', 8, [['chief merchant', 3]]], ['clerk', 2]]],
      ['rank', 5, [['chief merchant', 3]]],
    ]);
  });

  it('names an item by the way to it, so that a record with two ways to it is two items', () => {
    const [commerce, rank] = buildRecordTree(counted, { describe: describeLevel });

    expect(commerce.children![0].children![0].id).toBe('c:trade|c:merchant|c:chief');
    expect(rank.children![0].id).toBe('c:rank|c:chief');
  });

  it('gives a level that is a value itself a row for itself, the first of the rows below it', () => {
    const own = new Map([['c:trade|c:merchant', 5], ['c:trade|c:clerk', 2]]);
    const [commerce] = buildRecordTree(counted, { describe: describeLevel, own });
    const [merchant, clerk] = commerce.children!;

    expect(merchant.children!.map(({ id, label, count }) => [id, label, count])).toEqual([
      ['c:trade|c:merchant|', 'not further specified', 5],
      ['c:trade|c:merchant|c:chief', 'chief merchant', 3],
    ]);
    // Nothing is below it: it is itself already. And commerce is no value itself
    expect(clerk.children).toEqual([]);
    expect(commerce.children!.map(({ label }) => label)).toEqual(['merchant', 'clerk']);
  });

  it('has the pill of a level, and none for the row of the level itself', () => {
    const describe = (id: string) => ({ label: labels[id], pill: `concept:${id}` });
    const [commerce] = buildRecordTree(counted, { describe, own: new Map([['c:trade', 1]]) });

    expect(commerce.pill).toBe('concept:c:trade');
    expect(commerce.children![0]).toEqual({ id: 'c:trade|', label: 'not further specified', count: 1, itself: true });
  });

  it('leaves out a level without a label, but for one with a labelled level below it: that is shown by its id', () => {
    const withUnknown = new Map([...counted, ['x:gone', 4], ['x:hidden', 3], ['x:hidden|c:clerk', 3]]);

    expect(outline(buildRecordTree(withUnknown, { describe: describeLevel })).map((item) => (item as unknown[])[0]))
      .toEqual(['commerce', 'rank', 'x:hidden']);
  });

  it('has only the levels with levels below them, for values that are the results themselves', () => {
    expect(outline(buildRecordTree(counted, { describe: describeLevel, onlyParents: true }))).toEqual([
      ['commerce', 10, [['merchant', 8]]],
      ['rank', 5],
    ]);
  });
});

describe(withSelected.name, () => {
  it('keeps a ticked level without results in the tree, with the levels above it', () => {
    const all = withSelected(counted, ['c:rank|c:clerk', 'c:trade|c:merchant|']);

    expect(all.get('c:rank|c:clerk')).toBe(0);
    expect(all.get('c:rank')).toBe(5);
    expect(all.get('c:trade|c:merchant')).toBe(8);
    expect(all.size).toBe(counted.size + 1);
  });
});

describe(listTree.name, () => {
  const tree = buildRecordTree(counted, { describe: (id) => ({ label: labels[id], names: id === 'c:chief' ? ['opperkoopman'] : undefined }) });

  it('lists the first level, and says how many items it has', () => {
    const { items, total } = listTree(tree);

    expect(items.map(({ label }) => label)).toEqual(['commerce', 'rank']);
    expect(total).toBe(2);
  });

  it('keeps what has the text in its label or in another name, with the levels above it, and says by which name', () => {
    const { items, total } = listTree(tree, { text: 'opper' });

    expect(total).toBe(2);
    expect(items[0].children![0].children![0]).toMatchObject({ label: 'chief merchant', also: 'opperkoopman' });
    expect(listTree(tree, { text: 'clerk' }).items.map(({ label }) => label)).toEqual(['commerce']);
  });

  it('lists the items with a selected value in them first, also when they do not have the text', () => {
    expect(listTree(tree, { selected: ['c:rank|c:chief'] }).items.map(({ label }) => label)).toEqual(['rank', 'commerce']);

    const { items, total } = listTree(tree, { text: 'clerk', selected: ['c:rank|c:chief'] });
    expect(items.map(({ label }) => label)).toEqual(['rank', 'commerce']);
    expect(total).toBe(2);
    // All of it, not a part: nothing of it was searched for
    expect(items[0].partial).toBeUndefined();
    expect(items[0].children).toHaveLength(1);
  });

  it('leaves the other names out of the answer: they were to search by', () => {
    expect(JSON.stringify(listTree(tree))).not.toContain('opperkoopman');
  });

  it('lists as many items as a list holds at most, and every item with a selected value', () => {
    const count = maxListedValues + 50;
    const many = new Map(Array.from({ length: count }, (_, at) => [`c:${at}`, count + 50 - at]));
    const last = `c:${count - 1}`;
    const { items, total } = listTree(buildRecordTree(many, { describe: (id) => ({ label: id }) }), { selected: [`${last}|c:x`] });

    expect(total).toBe(count);
    expect(items).toHaveLength(maxListedValues);
    expect(items[0].id).toBe(last);
  });
});
