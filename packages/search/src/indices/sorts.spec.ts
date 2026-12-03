import { describe, expect, it } from 'vitest';
import { getSorts, toElasticSort, toSort } from './sorts';

describe(getSorts.name, () => {
  it('has the orders by date for a tab whose results have dates', () => {
    expect(getSorts('documents')).toEqual(['relevance', 'oldest', 'newest']);
    expect(getSorts('ships')).toEqual(['relevance', 'oldest', 'newest']);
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
  });
});

describe(toElasticSort.name, () => {
  it('leaves the order to Elasticsearch for relevance', () => {
    expect(toElasticSort('relevance', 'documents')).toBeUndefined();
  });

  it('sorts the oldest first by the first date, with what has no date last', () => {
    expect(toElasticSort('oldest', 'documents')).toEqual([{ startDate: { order: 'asc', mode: 'min', missing: '_last' } }, '_score']);
    expect(toElasticSort('oldest', 'ships')).toEqual([{ dateBegin: { order: 'asc', mode: 'min', missing: '_last' } }, '_score']);
  });

  it('sorts the newest first by the last date, with what has no date last', () => {
    expect(toElasticSort('newest', 'documents')).toEqual([{ endDate: { order: 'desc', mode: 'max', missing: '_last' } }, '_score']);
    expect(toElasticSort('newest', 'persons')).toEqual([{ dateEnd: { order: 'desc', mode: 'max', missing: '_last' } }, '_score']);
  });

  it('does not sort by date on a tab without dates', () => {
    expect(toElasticSort('oldest', 'places')).toBeUndefined();
  });
});
