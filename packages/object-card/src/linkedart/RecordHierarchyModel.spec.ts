import { describe, expect, it } from 'vitest';
import { buildRecordHierarchy, containsRecord } from './RecordHierarchyModel.ts';

describe(buildRecordHierarchy.name, () => {
  it('nests voyages under their parent while keeping unrelated voyages at the root', () => {
    const child = { id: 'child', type: 'Voyage', part_of: [{ id: 'parent', type: 'Voyage' }] };
    const parent = { id: 'parent', type: 'Voyage' };
    const unrelated = { id: 'unrelated', type: 'Voyage' };

    const hierarchy = buildRecordHierarchy([child, unrelated, parent]);

    expect(hierarchy.map(({ record }) => record.id)).toEqual(['unrelated', 'parent']);
    expect(hierarchy[1].children.map(({ record }) => record.id)).toEqual(['child']);
  });

  it('renders repeated parent and child references only once', () => {
    const parent = { id: 'parent', type: 'Voyage' };
    const child = { id: 'child', type: 'Voyage', part_of: [parent] };
    const hierarchy = buildRecordHierarchy([parent, child, parent, child]);
    expect(hierarchy).toHaveLength(1);
    expect(hierarchy[0].children).toHaveLength(1);
  });

  it('keeps voyages at the root when their parent is not part of the list', () => {
    const child = { id: 'child', type: 'Voyage', part_of: [{ id: 'missing-parent', type: 'Voyage' }] };

    expect(buildRecordHierarchy([child]).map(({ record }) => record.id)).toEqual(['child']);
  });

  it('breaks parent cycles instead of recursing indefinitely', () => {
    const first = { id: 'first', type: 'Voyage', part_of: [{ id: 'second', type: 'Voyage' }] };
    const second = { id: 'second', type: 'Voyage', part_of: [{ id: 'first', type: 'Voyage' }] };

    const hierarchy = buildRecordHierarchy([first, second]);

    expect(hierarchy).toHaveLength(1);
    expect(hierarchy[0].children).toHaveLength(1);
  });
  it('groups a recorded reign under its dynasty', () => {
    const dynasty = { id: 'dynasty:Dynasty_1', type: 'Sovereignty' };
    const reign = {
      id: 'reign:Reign_0045', type: 'Sovereignty', part_of: [dynasty],
    };
    const hierarchy = buildRecordHierarchy([reign, dynasty]);
    expect(hierarchy.map(({ record }) => record.id)).toEqual([dynasty.id]);
    expect(hierarchy[0].children[0].record.id).toBe(reign.id);
  });

});

describe(containsRecord.name, () => {
  const [parent] = buildRecordHierarchy([
    { id: 'parent', type: 'Voyage' },
    { id: 'child', type: 'Voyage', part_of: [{ id: 'parent', type: 'Voyage' }] },
  ]);

  it('finds a record among the descendants', () => {
    expect(containsRecord(parent, 'child')).toBe(true);
  });

  it('does not find a record outside the node', () => {
    expect(containsRecord(parent.children[0], 'parent')).toBe(false);
  });
});

describe('record hierarchy safeguards', () => {
  it('deduplicates IDs without dropping anonymous records', () => {
    const dynasty = { type: 'Sovereignty', id: 'dynasty' };
    expect(buildRecordHierarchy([dynasty, dynasty, { type: 'Sovereignty' }, { type: 'Sovereignty' }])).toHaveLength(3);
  });

  it('chooses a parent in the displayed hierarchy over an unrelated part_of link', () => {
    const dynasty = { type: 'Sovereignty', id: 'dynasty' };
    const reign = { type: 'Sovereignty', id: 'reign', part_of: [{ type: 'Group', id: 'elsewhere' }, dynasty] };
    expect(buildRecordHierarchy([reign, dynasty])[0].children[0].record.id).toBe('reign');
  });

  it('retains every record when a branch enters an ancestor cycle', () => {
    const records = [
      { type: 'Sovereignty', id: 'reign', part_of: [{ type: 'Sovereignty', id: 'dynasty-1' }] },
      { type: 'Sovereignty', id: 'dynasty-1', part_of: [{ type: 'Sovereignty', id: 'dynasty-2' }] },
      { type: 'Sovereignty', id: 'dynasty-2', part_of: [{ type: 'Sovereignty', id: 'dynasty-1' }] },
    ];
    const pending = [...buildRecordHierarchy(records)];
    const ids: string[] = [];
    while (pending.length) {
      const node = pending.pop()!;
      ids.push(node.key);
      pending.push(...node.children);
      expect(ids.length).toBeLessThanOrEqual(3);
    }
    expect(ids.sort()).toEqual(['dynasty-1', 'dynasty-2', 'reign']);
  });
});
