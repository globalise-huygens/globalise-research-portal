import { describe, expect, it } from 'vitest';
import { toPeriod, toYears } from './dateText';

describe(toPeriod.name, () => {
  it.each([
    ['a whole year', '1734-01-01', '1734-12-31', ['1734']],
    ['whole years', '1734-01-01', '1736-12-31', ['1734', '1736']],
    ['a day', '1694-02-11', '1694-02-11', ['11 Feb 1694']],
    ['days', '1750-02-13', '1750-11-25', ['13 Feb 1750', '25 Nov 1750']],
    ['a part of a year', '1694-01-01', '1694-06-30', ['1 Jan 1694', '30 Jun 1694']],
    ['dates with a time', '1694-02-11T00:00:00', '1694-02-11T23:59:59', ['11 Feb 1694']],
    ['a year before 1000', '0900-01-01', '0900-12-31', ['900']],
  ])('writes %s as short as it can', (_name, start, end, period) => {
    expect(toPeriod(start, end)).toEqual(period);
  });

  it('writes the one date of a document that has only its start or its end', () => {
    expect(toPeriod('1694-02-11', undefined)).toEqual(['11 Feb 1694']);
    expect(toPeriod(undefined, '1694-02-11')).toEqual(['11 Feb 1694']);
  });

  it('writes nothing for a document without dates, or with something else than a date', () => {
    expect(toPeriod()).toEqual([]);
    expect(toPeriod('', '')).toEqual([]);
    expect(toPeriod('unknown', 'unknown')).toEqual([]);
  });
});

describe(toYears.name, () => {
  it('writes the earliest and the latest year of all dates', () => {
    expect(toYears(['1699-01-01T00:00:00', '1684-12-24T00:00:00', '1725-12-31T23:59:59', '1701-01-01T00:00:00']))
      .toEqual(['1684', '1725']);
  });

  it('writes one year for dates within a year, in whatever order', () => {
    expect(toYears(['1691-12-31T23:59:59', '1691-01-01T00:00:00'])).toEqual(['1691']);
  });

  it('writes nothing for a record without dates', () => {
    expect(toYears([])).toEqual([]);
    expect(toYears(['', 'unknown'])).toEqual([]);
  });
});
