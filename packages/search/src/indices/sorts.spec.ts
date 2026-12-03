import { describe, expect, it } from 'vitest';
import { getSorts, toElasticSort, toSort } from './sorts';

describe(getSorts.name, () => {
  it('has the orders by date for a tab whose results have dates', () => {
    expect(getSorts('ships')).toEqual(['relevance', 'oldest', 'newest']);
  });

  it('has the order by inventory number for the documents only', () => {
    expect(getSorts('documents')).toEqual(['relevance', 'oldest', 'newest', 'inventory']);
    expect(getSorts('persons')).not.toContain('inventory');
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
      { _script: { type: 'number', order: 'desc', script: expect.objectContaining({ params: { fields: ['startDate', 'endDate'], oldest: false } }) as object } },
      '_score',
    ]);
  });

  it('does not sort by date on a tab without dates', () => {
    expect(toElasticSort('oldest', 'places')).toBeUndefined();
  });

  it('sorts the documents by the number of their inventory number, then its letter, then their place in the volume', () => {
    expect(toElasticSort('inventory', 'documents')).toEqual([
      { _script: { type: 'number', order: 'asc', script: expect.objectContaining({ params: { field: 'inventoryNumber' } }) as object } },
      { inventoryNumber: 'asc' },
      { name: 'asc' },
    ]);
  });

  it('does not sort by inventory number on a tab whose results have none', () => {
    expect(toElasticSort('inventory', 'ships')).toBeUndefined();
  });
});
