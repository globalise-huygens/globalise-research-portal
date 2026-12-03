import { describe, expect, it } from 'vitest';
import { toPeriodText, toYearsText } from './dateText';

describe(toPeriodText.name, () => {
  it.each([
    ['a whole year', '1734-01-01', '1734-12-31', '1734'],
    ['whole years', '1734-01-01', '1736-12-31', '1734–1736'],
    ['a day', '1694-02-11', '1694-02-11', '11 Feb 1694'],
    ['days', '1694-02-11', '1695-03-03', '11 Feb 1694 – 3 Mar 1695'],
    ['a part of a year', '1694-01-01', '1694-06-30', '1 Jan 1694 – 30 Jun 1694'],
    ['dates with a time', '1694-02-11T00:00:00', '1694-02-11T23:59:59', '11 Feb 1694'],
    ['a year before 1000', '0900-01-01', '0900-12-31', '900'],
  ])('writes %s as short as it can', (_name, start, end, text) => {
    expect(toPeriodText(start, end)).toBe(text);
  });

  it('writes the one date of a document that has only its start or its end', () => {
    expect(toPeriodText('1694-02-11', undefined)).toBe('11 Feb 1694');
    expect(toPeriodText(undefined, '1694-02-11')).toBe('11 Feb 1694');
  });

  it('writes nothing for a document without dates, or with something else than a date', () => {
    expect(toPeriodText()).toBeUndefined();
    expect(toPeriodText('', '')).toBeUndefined();
    expect(toPeriodText('unknown', 'unknown')).toBeUndefined();
  });
});

describe(toYearsText.name, () => {
  it('writes the earliest and the latest year of all dates', () => {
    expect(toYearsText(['1699-01-01T00:00:00', '1684-12-24T00:00:00', '1725-12-31T23:59:59', '1701-01-01T00:00:00']))
      .toBe('1684–1725');
  });

  it('writes one year for dates within a year, in whatever order', () => {
    expect(toYearsText(['1691-12-31T23:59:59', '1691-01-01T00:00:00'])).toBe('1691');
  });

  it('writes nothing for a record without dates', () => {
    expect(toYearsText([])).toBeUndefined();
    expect(toYearsText(['', 'unknown'])).toBeUndefined();
  });
});
