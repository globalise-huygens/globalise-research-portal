import { describe, expect, it } from 'vitest';
import { createConceptHierarchy } from './conceptHierarchy';
import { buildConceptTree, groupConcepts, toLastLevel, toRowKey, toTreeLevel } from './conceptTree';

const hierarchy = createConceptHierarchy({
  generated: '2026-12-03',
  source: 'test',
  schemes: {
    occupations: { label: 'Occupations', top: ['by-activity', 'rank'] },
    seafarers: { label: 'Seafarers', top: ['mate'] },
  },
  concepts: {
    // A sailor is in the scheme of the seafarers, and hangs below the top of the occupations
    'sailor': { broader: ['by-activity'], schemes: ['occupations', 'seafarers'] },
    'mate': { broader: [], schemes: ['seafarers'] },
    'by-activity': { broader: [], schemes: ['occupations'] },
    'rank': { broader: [], schemes: ['occupations'] },
    'military': { broader: ['by-activity'], schemes: ['occupations'] },
    'soldier': { broader: ['military'], schemes: ['occupations'] },
    'sergeant': { broader: ['soldier', 'rank'], schemes: ['occupations'] },
  },
});
const labels: Record<string, string> = {
  'occupations': 'Occupations', 'by-activity': 'By activity', 'rank': 'Rank', 'military': 'Military', 'soldier': 'Soldier',
  'sergeant': 'Sergeant', 'sailor': 'Sailor',
};
const describeConcept = (id: string) => (labels[id] ? { label: labels[id] } : undefined);
const shape = (items: { id: string; count: number; children?: { id: string; count: number }[] }[]): unknown =>
  items.map(({ id, count, children = [] }) => (children.length > 0 ? [id, count, shape(children)] : [id, count]));

describe(groupConcepts.name, () => {
  it('puts a value under every way to it, and gives each level the values at or below it', () => {
    const { paths, groups } = groupConcepts(hierarchy, ['soldier', 'sergeant']);

    expect(paths).toEqual([
      ['by-activity', 'military', 'soldier'],
      ['by-activity', 'military', 'soldier', 'sergeant'],
      ['rank', 'sergeant'],
    ]);
    expect([...groups.get('military')!].sort()).toEqual(['military', 'sergeant', 'soldier']);
    expect([...groups.get('soldier')!].sort()).toEqual(['sergeant', 'soldier']);
    expect([...groups.get('rank')!].sort()).toEqual(['rank', 'sergeant']);
    expect(groups.has('sergeant')).toBe(false);
  });

  it('starts at the concept schemes when asked, and keeps a value that the thesaurus does not know', () => {
    const { paths, groups } = groupConcepts(hierarchy, ['sailor', 'stranger'], true);

    expect(paths).toEqual([['occupations', 'by-activity', 'sailor'], ['stranger']]);
    expect([...groups.keys()]).toEqual(['occupations', 'by-activity']);
  });

  it('gives a scheme every value that is in it, also one that hangs below the top of another scheme: what its filter finds', () => {
    const { paths, groups } = groupConcepts(hierarchy, ['sailor', 'mate', 'soldier'], true);

    // The sailor is shown below the occupations only
    expect(paths).toEqual([['occupations', 'by-activity', 'sailor'], ['seafarers', 'mate'], ['occupations', 'by-activity', 'military', 'soldier']]);
    expect([...groups.get('seafarers')!].sort()).toEqual(['mate', 'sailor', 'seafarers']);
    expect([...groups.get('occupations')!].sort()).toEqual(['occupations', 'sailor', 'soldier']);
  });
});

describe(buildConceptTree.name, () => {
  const counts: Record<string, number> = { 'by-activity': 12, 'military': 9, 'soldier': 8, 'sergeant': 2, 'rank': 2, 'sailor': 5 };
  const count = (id: string) => counts[id] ?? 0;

  it('makes a tree with the way of an item as its id, and the items with the most results first', () => {
    const { paths } = groupConcepts(hierarchy, ['sergeant', 'soldier', 'sailor']);

    expect(shape(buildConceptTree(paths, { count, describe: describeConcept }))).toEqual([
      ['by-activity', 12, [
        ['by-activity|military', 9, [
          ['by-activity|military|soldier', 8, [['by-activity|military|soldier|sergeant', 2]]],
        ]],
        ['by-activity|sailor', 5],
      ]],
      ['rank', 2, [['rank|sergeant', 2]]],
    ]);
  });

  it('gives an item its label and other names, and leaves out a value without a label', () => {
    const { paths } = groupConcepts(hierarchy, ['sailor', 'stranger']);
    const tree = buildConceptTree(paths, { count, describe: (id) => (id === 'sailor' ? { label: 'sailor', names: ['matroos'] } : describeConcept(id)) });

    expect(tree).toHaveLength(1);
    expect(tree[0].children![0]).toMatchObject({ id: 'by-activity|sailor', label: 'sailor', names: ['matroos'] });
  });

  it('gives a level that is a value itself a row of its own, the first below it: the rows below a level are together the level', () => {
    const { paths } = groupConcepts(hierarchy, ['sergeant', 'soldier', 'sailor']);
    const own: Record<string, number> = { soldier: 6, sergeant: 2, sailor: 5 };
    const tree = buildConceptTree(paths, { count, describe: describeConcept, countOwn: (id) => own[id] });

    const [byActivity] = tree;
    const [military, sailor] = byActivity.children!;
    const [soldier] = military.children!;
    // The military are no value, so they have no row of their own; a sailor has nothing below it
    expect(shape(military.children!)).toEqual([['by-activity|military|soldier', 8, [
      ['by-activity|military|soldier|', 6],
      ['by-activity|military|soldier|sergeant', 2],
    ]]]);
    expect(soldier.children![0]).toEqual({ id: 'by-activity|military|soldier|', label: 'Soldier itself', count: 6 });
    expect(sailor.children).toEqual([]);
  });

  it('keeps only the levels with values below them, for values that are the results themselves', () => {
    const { paths, groups } = groupConcepts(hierarchy, ['soldier', 'sergeant', 'sailor'], true);
    const tree = buildConceptTree(paths, { count, describe: describeConcept, onlyGroups: new Set(groups.keys()) });

    // A sergeant and a sailor are results, not levels; a soldier is a level, for the sergeant below
    expect(shape(tree)).toEqual([
      ['occupations', 0, [
        ['occupations|by-activity', 12, [['occupations|by-activity|military', 9, [['occupations|by-activity|military|soldier', 8]]]]],
        ['occupations|rank', 2],
      ]],
    ]);
  });
});

describe(toTreeLevel.name, () => {
  it('is the concept at the end of a way, with what is below it', () => {
    expect(toTreeLevel('a|b|c')).toEqual({ id: 'c', itself: false });
    expect(toTreeLevel('https://id.globalise.nl/hdl:20.500.14722/thesaurus:c')).toEqual({ id: 'c', itself: false });
  });

  it('is the concept itself for the row of a level itself, whose way ends with nothing', () => {
    expect(toTreeLevel('a|b|')).toEqual({ id: 'b', itself: true });
    expect(toTreeLevel('b|')).toEqual({ id: 'b', itself: true });
  });
});

describe(toRowKey.name, () => {
  it('is the concept of a row, whatever the way to it', () => {
    expect(toRowKey('a|b|c')).toBe('c');
    expect(toRowKey('x|c')).toBe('c');
    expect(toRowKey('c')).toBe('c');
  });

  it('is another thing for the row of a concept itself', () => {
    expect(toRowKey('a|b|')).toBe('b|');
    expect(toRowKey('x|b|')).toBe('b|');
  });
});

describe(toLastLevel.name, () => {
  it('is the last level of a way, and a single level itself', () => {
    expect(toLastLevel('a|b|c')).toBe('c');
    expect(toLastLevel('c')).toBe('c');
  });
});
