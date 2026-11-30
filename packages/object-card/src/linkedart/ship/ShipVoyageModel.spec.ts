import { describe, expect, it } from 'vitest';
import { buildVoyageHierarchy } from './ShipVoyageModel.ts';

describe(buildVoyageHierarchy.name, () => {
  it('nests voyages under their parent while keeping unrelated voyages at the root', () => {
    const child = { id: 'child', type: 'Voyage', part_of: [{ id: 'parent', type: 'Voyage' }] };
    const parent = { id: 'parent', type: 'Voyage' };
    const unrelated = { id: 'unrelated', type: 'Voyage' };

    const hierarchy = buildVoyageHierarchy([child, unrelated, parent]);

    expect(hierarchy.map(({ voyage }) => voyage.id)).toEqual(['unrelated', 'parent']);
    expect(hierarchy[1].children.map(({ voyage }) => voyage.id)).toEqual(['child']);
  });

  it('keeps voyages at the root when their parent is not part of the list', () => {
    const child = { id: 'child', type: 'Voyage', part_of: [{ id: 'missing-parent', type: 'Voyage' }] };

    expect(buildVoyageHierarchy([child]).map(({ voyage }) => voyage.id)).toEqual(['child']);
  });

  it('renders repeated voyage references only once', () => {
    const parent = { id: 'parent', type: 'Voyage' };
    const child = { id: 'child', type: 'Voyage', part_of: [parent] };
    const hierarchy = buildVoyageHierarchy([parent, child, parent, child]);
    expect(hierarchy).toHaveLength(1);
    expect(hierarchy[0].children).toHaveLength(1);
  });

  it('keeps a branch attached when its ancestors form a cycle', () => {
    const first = { id: 'first', type: 'Voyage', part_of: [{ id: 'second', type: 'Voyage' }] };
    const second = { id: 'second', type: 'Voyage', part_of: [{ id: 'third', type: 'Voyage' }] };
    const third = { id: 'third', type: 'Voyage', part_of: [{ id: 'second', type: 'Voyage' }] };
    const hierarchy = buildVoyageHierarchy([first, second, third]);
    const ids: string[] = [];
    const pending = [...hierarchy];
    while (pending.length) {
      const node = pending.pop()!;
      ids.push(node.key);
      pending.push(...node.children);
      expect(ids.length).toBeLessThanOrEqual(3);
    }
    expect(ids.sort()).toEqual(['first', 'second', 'third']);
  });

  it('breaks parent cycles instead of recursing indefinitely', () => {
    const first = { id: 'first', type: 'Voyage', part_of: [{ id: 'second', type: 'Voyage' }] };
    const second = { id: 'second', type: 'Voyage', part_of: [{ id: 'first', type: 'Voyage' }] };

    const hierarchy = buildVoyageHierarchy([first, second]);

    expect(hierarchy).toHaveLength(1);
    expect(hierarchy[0].children).toHaveLength(1);
  });
});
