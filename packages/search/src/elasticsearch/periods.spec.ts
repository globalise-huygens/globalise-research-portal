import { describe, expect, it } from 'vitest';
import { dateRange } from '../fields/facets';
import { toPeriods } from './periods';

describe(toPeriods.name, () => {
  it('splits the years of the date facet in periods of 25 years', () => {
    const periods = toPeriods(dateRange);
    expect(periods).toHaveLength(9);
    expect(periods[0]).toEqual({ start: 1600, end: 1624 });
    expect(periods[8]).toEqual({ start: 1800, end: 1824 });
  });

  it('ends the last period at the last year', () => {
    expect(toPeriods({ from: 1600, to: 1639, step: 25 })).toEqual([{ start: 1600, end: 1624 }, { start: 1625, end: 1639 }]);
  });
});
