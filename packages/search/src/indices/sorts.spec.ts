import { describe, expect, it } from 'vitest';
import { getSorts, toElasticSort, toSort } from './sorts';

describe(getSorts.name, () => {
  it('has the orders by date for a tab whose results have dates', () => {
    expect(getSorts('ships')).toEqual(['relevance', 'oldest', 'newest']);
  });

  it('has the order by inventory number for the documents only', () => {
    expect(getSorts('documents')).toEqual(['relevance', 'oldest', 'newest', 'inventory', 'inventory-desc']);
    expect(getSorts('persons')).not.toContain('inventory');
    expect(getSorts('persons')).not.toContain('inventory-desc');
  });

  it('has one order for a tab whose results have no dates', () => {
    expect(getSorts('places')).toEqual(['relevance']);
    expect(getSorts('concepts')).toEqual(['relevance']);
  });
});

describe(toSort.name, () => {
  it('reads the order of the url', () => {
    expect(toSort('newest', 'persons')).toBe('newest');
  });

  it('is by relevance without an order, for an order that is none, and on a tab without dates', () => {
    expect(toSort(undefined, 'persons')).toBe('relevance');
    expect(toSort('date', 'persons')).toBe('relevance');
    expect(toSort('oldest', 'places')).toBe('relevance');
    expect(toSort('inventory', 'ships')).toBe('relevance');
    expect(toSort('inventory-desc', 'ships')).toBe('relevance');
  });

  it('reads the order by inventory number both ways', () => {
    expect(toSort('inventory', 'documents')).toBe('inventory');
    expect(toSort('inventory-desc', 'documents')).toBe('inventory-desc');
  });
});

describe(toElasticSort.name, () => {
  it('leaves the order to Elasticsearch for relevance', () => {
    expect(toElasticSort('relevance', 'documents')).toBeUndefined();
  });

  it('sorts the oldest first by the earliest date in both date fields, and then by relevance', () => {
    expect(toElasticSort('oldest', 'ships')).toEqual([
      { _script: { type: 'number', order: 'asc', script: expect.objectContaining({ params: { fields: ['dateBegin', 'dateEnd'], oldest: true } }) as object } },
      '_score',
    ]);
  });

  it('sorts the newest first by the latest date in both date fields', () => {
    expect(toElasticSort('newest', 'documents')).toEqual([
      { _script: { type: 'number', order: 'desc', script: expect.objectContaining({ params: { fields: ['dateBegin', 'dateEnd'], oldest: false } }) as object } },
      '_score',
    ]);
  });

  it('does not sort by date on a tab without dates', () => {
    expect(toElasticSort('oldest', 'places')).toBeUndefined();
  });

  it('sorts the documents by the number of their inventory number, then its letter, then their place in the volume', () => {
    expect(toElasticSort('inventory', 'documents')).toEqual([
      { _script: { type: 'number', order: 'asc', script: expect.objectContaining({ params: { field: 'inventoryNumber', last: 2147483647 } }) as object } },
      { inventoryNumber: 'asc' },
      { name: 'asc' },
    ]);
  });

  it('sorts the highest inventory number first as the same order the other way round, with what has no number still last', () => {
    expect(toElasticSort('inventory-desc', 'documents')).toEqual([
      { _script: { type: 'number', order: 'desc', script: expect.objectContaining({ params: { field: 'inventoryNumber', last: -1 } }) as object } },
      { inventoryNumber: 'desc' },
      { name: 'desc' },
    ]);
  });

  it('does not sort by inventory number on a tab whose results have none', () => {
    expect(toElasticSort('inventory', 'ships')).toBeUndefined();
  });
});
