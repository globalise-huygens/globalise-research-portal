import { describe, expect, it } from 'vitest';
import { toTabFacetKey, toTabFacets } from './tabFacets';

describe(toTabFacets.name, () => {
  const selected = {
    ead: ['1.04.02'],
    profession: ['a|b'],
    date: ['1700:1710'],
    'persons.occupation': ['c'],
  };

  it('gives the documents their own facets, and not those of another tab', () => {
    expect(toTabFacets(selected, 'documents')).toEqual({ ead: ['1.04.02'], profession: ['a|b'], date: ['1700:1710'] });
  });

  it('gives a tab none of the facets of the documents', () => {
    // The records get their facets, and the shared date, in task 7
    expect(toTabFacets(selected, 'persons')).toBeUndefined();
    expect(toTabFacets(selected, 'ships')).toBeUndefined();
  });

  it('gives nothing when nothing is selected', () => {
    expect(toTabFacets(undefined, 'documents')).toBeUndefined();
    expect(toTabFacets({ ead: [] }, 'documents')).toBeUndefined();
  });
});

describe(toTabFacetKey.name, () => {
  it('puts the tab before the key', () => {
    expect(toTabFacetKey('persons', 'occupation')).toBe('persons.occupation');
  });
});
