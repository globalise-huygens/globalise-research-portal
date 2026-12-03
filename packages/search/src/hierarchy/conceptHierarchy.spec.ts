import { describe, expect, it } from 'vitest';
import { createConceptHierarchy } from './conceptHierarchy';
import type { ConceptHierarchyFile } from './thesaurusRecords';

// occupations: by-activity > military > soldier > sergeant; rank > sergeant; watercraft > sloop
const file: ConceptHierarchyFile = {
  generated: '2026-12-03',
  source: 'test',
  schemes: {
    occupations: { label: 'Occupations', top: ['by-activity', 'rank'] },
    ships: { label: 'Ship types', top: ['watercraft'] },
    commanders: { label: 'Commanders', top: ['military'] },
  },
  concepts: {
    'by-activity': { broader: [], schemes: ['occupations'] },
    'rank': { broader: [], schemes: ['occupations'] },
    'military': { broader: ['by-activity'], schemes: ['occupations', 'commanders'] },
    'soldier': { broader: ['military'], schemes: ['occupations'] },
    'sergeant': { broader: ['soldier', 'rank'], schemes: ['occupations'] },
    'watercraft': { broader: [], schemes: ['ships'] },
    'sloop': { broader: ['watercraft'], schemes: ['ships'] },
    'loop-a': { broader: ['loop-b'], schemes: ['ships'] },
    'loop-b': { broader: ['loop-a'], schemes: ['ships'] },
    'stray': { broader: [], schemes: ['ships'] },
  },
};
const hierarchy = createConceptHierarchy(file);

describe(createConceptHierarchy.name, () => {
  it('knows the concepts and the schemes', () => {
    expect(hierarchy.hasConcept('soldier')).toBe(true);
    expect(hierarchy.hasConcept('occupations')).toBe(false);
    expect(hierarchy.hasScheme('occupations')).toBe(true);
    expect(hierarchy.schemeLabel('ships')).toBe('Ship types');
    expect(hierarchy.schemeLabel('soldier')).toBeUndefined();
  });

  it('gives a concept with every concept below it, at every level', () => {
    expect([...hierarchy.withNarrower('military')].sort()).toEqual(['military', 'sergeant', 'soldier']);
    expect([...hierarchy.withNarrower('sloop')]).toEqual(['sloop']);
    expect([...hierarchy.withNarrower('unknown')]).toEqual(['unknown']);
  });

  it('gives every concept of a scheme, with what is below them', () => {
    expect([...hierarchy.withNarrower('ships')].sort()).toEqual(['loop-a', 'loop-b', 'sloop', 'stray', 'watercraft']);
    // The military are in the scheme of the commanders; the soldiers below them are not, and count
    expect([...hierarchy.withNarrower('commanders')].sort()).toEqual(['military', 'sergeant', 'soldier']);
  });

  it('gives the same answer for a concept each time, and does not keep what it does not know', () => {
    expect(hierarchy.withNarrower('military')).toBe(hierarchy.withNarrower('military'));
    expect(hierarchy.withNarrower('unknown')).not.toBe(hierarchy.withNarrower('unknown'));
  });

  it('gives each way from the top down to a concept: one per broader concept', () => {
    expect(hierarchy.pathsTo('sloop')).toEqual([['watercraft', 'sloop']]);
    expect(hierarchy.pathsTo('sergeant')).toEqual([['by-activity', 'military', 'soldier', 'sergeant'], ['rank', 'sergeant']]);
    expect(hierarchy.pathsTo('rank')).toEqual([['rank']]);
    expect(hierarchy.pathsTo('unknown')).toEqual([]);
  });

  it('starts a way at the scheme of its top concept, and at every scheme that a concept on the way is the top of', () => {
    expect(hierarchy.pathsTo('sloop', true)).toEqual([['ships', 'watercraft', 'sloop']]);
    expect(hierarchy.pathsTo('soldier', true)).toEqual([
      ['occupations', 'by-activity', 'military', 'soldier'],
      ['commanders', 'military', 'soldier'],
    ]);
  });

  it('puts a top concept that is the top of no scheme under the scheme that it is in', () => {
    expect(hierarchy.pathsTo('stray', true)).toEqual([['ships', 'stray']]);
  });

  it('does not go round when two concepts are below each other', () => {
    expect(hierarchy.pathsTo('loop-a')).toEqual([['loop-b', 'loop-a']]);
    expect([...hierarchy.withNarrower('loop-a')].sort()).toEqual(['loop-a', 'loop-b']);
  });
});
