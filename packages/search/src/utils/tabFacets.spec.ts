import { describe, expect, it } from 'vitest';
import { toTabFacets } from './tabFacets';

describe(toTabFacets.name, () => {
  const selected = {
    'ead': ['1.04.02'],
    'date': ['1700:1710'],
    'persons.occupation': ['c'],
    'ships.type': ['fluit'],
  };

  it('gives the documents their own facets, and not those of another tab', () => {
    expect(toTabFacets(selected, 'documents')).toEqual({ ead: ['1.04.02'], date: ['1700:1710'] });
  });

  it('gives a tab with records its own facets, by the key of the facet without the tab', () => {
    expect(toTabFacets(selected, 'persons')).toEqual({ date: ['1700:1710'], occupation: ['c'] });
    expect(toTabFacets(selected, 'ships')).toEqual({ date: ['1700:1710'], type: ['fluit'] });
  });

  it('gives every tab with dates the selected period, and the tabs without dates none', () => {
    expect(toTabFacets({ date: ['1700:1710'] }, 'conversions')).toEqual({ date: ['1700:1710'] });
    expect(toTabFacets({ date: ['1700:1710'] }, 'places')).toBeUndefined();
    expect(toTabFacets({ date: ['1700:1710'] }, 'concepts')).toBeUndefined();
  });

  it('gives nothing when nothing is selected', () => {
    expect(toTabFacets(undefined, 'documents')).toBeUndefined();
    expect(toTabFacets({ ead: [] }, 'documents')).toBeUndefined();
  });
});
