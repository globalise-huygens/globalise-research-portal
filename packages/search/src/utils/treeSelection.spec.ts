import { describe, expect, it } from 'vitest';
import type { FacetItem } from '../elasticsearch/facetItems';
import { createTreeSelection } from './treeSelection';

const item = (id: string, ...children: FacetItem[]): FacetItem => ({ id, label: id, count: 1, ...(children.length > 0 && { children }) });

// officers > steward > (steward itself, steward's mate); mate > (mate itself, steward's mate, cook's mate)
const tree = [
  item('officers',
    item('officers|steward', item('officers|steward|'), item('officers|steward|stewards-mate')),
    item('officers|gunner')),
  item('mate', item('mate|'), item('mate|stewards-mate'), item('mate|cooks-mate')),
];
// The same concept in two places: the last level of the way to it, and `x|` for the row of x itself
const toKey = (id: string) => (id.endsWith('|') ? `${id.slice(0, -1).split('|').pop()}|` : id.split('|').pop()!);
const select = (...selected: string[]) => createTreeSelection(tree, new Set(selected), toKey);
const sorted = (selected: Set<string>) => [...selected].sort();

describe(createTreeSelection.name, () => {
  it('ticks an item when everything below it is ticked, and partly when some of it is', () => {
    const selection = select('officers|steward|stewards-mate');

    expect(selection.stateOf('officers|steward|stewards-mate')).toBe('ticked');
    expect(selection.stateOf('officers|steward|')).toBe('empty');
    expect(selection.stateOf('officers|steward')).toBe('partly');
    expect(selection.stateOf('officers')).toBe('partly');
    expect(selection.stateOf('officers|gunner')).toBe('empty');
  });

  it('ticks an item in every place where it is, and shows it in the items above each', () => {
    const selection = select('officers|steward|stewards-mate');

    expect(selection.stateOf('mate|stewards-mate')).toBe('ticked');
    expect(selection.stateOf('mate')).toBe('partly');
    expect(selection.stateOf('mate|cooks-mate')).toBe('empty');
  });

  it('ticks everything below a selected item, and the item itself', () => {
    const selection = select('officers|steward');

    expect(selection.stateOf('officers|steward')).toBe('ticked');
    expect(selection.stateOf('officers|steward|')).toBe('ticked');
    expect(selection.stateOf('mate|stewards-mate')).toBe('ticked');
    expect(selection.stateOf('officers')).toBe('partly');
  });

  it('selects the item that was ticked, and the item above it once everything below that is ticked', () => {
    expect(sorted(select().toggle('officers|steward|stewards-mate'))).toEqual(['officers|steward|stewards-mate']);
    expect(sorted(select('officers|steward|stewards-mate').toggle('officers|steward|'))).toEqual(['officers|steward']);
    expect(sorted(select('officers|steward').toggle('officers|gunner'))).toEqual(['officers']);
  });

  it('unticks an item in the place where it was not ticked: it is the same item', () => {
    expect(sorted(select('officers|steward|stewards-mate').toggle('mate|stewards-mate'))).toEqual([]);
    // From a ticked level: what is left of it stays
    expect(sorted(select('officers|steward').toggle('mate|stewards-mate'))).toEqual(['officers|steward|']);
  });

  it('says a ticked level once, also when a part of it is in another place', () => {
    expect(sorted(select('officers|steward|stewards-mate').toggle('mate'))).toEqual(['mate']);
    expect(sorted(select('mate').toggle('mate'))).toEqual([]);
  });

  it('ticks all that is below a partly ticked item', () => {
    expect(sorted(select('mate|cooks-mate').toggle('mate'))).toEqual(['mate']);
  });

  it('takes a selected value that names an item without the way to it', () => {
    const selection = select('stewards-mate');

    expect(selection.stateOf('officers|steward|stewards-mate')).toBe('ticked');
    expect(selection.stateOf('mate|stewards-mate')).toBe('ticked');
    expect(sorted(selection.toggle('officers|gunner'))).toEqual(['officers|gunner', 'officers|steward|stewards-mate']);
  });

  it('keeps a selected value that the tree does not have', () => {
    const selection = select('elsewhere|sailor');

    expect(sorted(selection.toggle('officers|gunner'))).toEqual(['elsewhere|sailor', 'officers|gunner']);
    expect(sorted(select('elsewhere|sailor', 'officers|gunner').toggle('officers|gunner'))).toEqual(['elsewhere|sailor']);
  });

  // A tree that the server searched: "officers" is there for the steward below it, without its gunner
  describe('with items of which only a part is listed', () => {
    const found = [{ ...item('officers', item('officers|steward', item('officers|steward|'), item('officers|steward|stewards-mate'))), partial: true }];
    const selectFound = (...selected: string[]) => createTreeSelection(found, new Set(selected), toKey);

    it('does not tick such an item when all its rows are ticked: it is more than its rows', () => {
      const selection = selectFound('officers|steward');

      expect(selection.stateOf('officers|steward')).toBe('ticked');
      expect(selection.stateOf('officers')).toBe('partly');
      // The filter stays what was ticked, not the level above it
      expect(sorted(selectFound('officers|steward|').toggle('officers|steward|stewards-mate'))).toEqual(['officers|steward']);
    });

    it('ticks it when it is selected itself, and selects all of it with a tick', () => {
      expect(selectFound('officers').stateOf('officers')).toBe('ticked');
      expect(selectFound('officers').stateOf('officers|steward|')).toBe('ticked');
      expect(sorted(selectFound('officers|steward').toggle('officers'))).toEqual(['officers']);
      expect(sorted(selectFound('officers').toggle('officers'))).toEqual([]);
    });
  });

  it('keeps the ticks by the id of an item when nothing says which items are the same: a list, the archive', () => {
    const selection = createTreeSelection(tree, new Set(['officers|steward|stewards-mate']));

    expect(selection.stateOf('mate|stewards-mate')).toBe('empty');
    expect(sorted(selection.toggle('mate|stewards-mate'))).toEqual(['mate|stewards-mate', 'officers|steward|stewards-mate']);
  });
});
