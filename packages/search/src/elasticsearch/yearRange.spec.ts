import { describe, expect, it } from 'vitest';
import { overlapsYears } from './yearRange';

describe(overlapsYears.name, () => {
  it('keeps what starts before the end of the years and ends after their start', () => {
    expect(overlapsYears('dateBegin', 'dateEnd', 1700, 1710)).toEqual({
      bool: { filter: [{ range: { dateBegin: { lte: '1710-12-31' } } }, { range: { dateEnd: { gte: '1700-01-01' } } }] },
    });
  });

  it('writes a year before 1000 in four digits', () => {
    expect(overlapsYears('dateBegin', 'dateEnd', 900, 950)).toEqual({
      bool: { filter: [{ range: { dateBegin: { lte: '0950-12-31' } } }, { range: { dateEnd: { gte: '0900-01-01' } } }] },
    });
  });

  it('lets the one date of a record stand for both, when asked', () => {
    expect(overlapsYears('dateBegin', 'dateEnd', 1620, 1620, { orOneDate: true })).toEqual({
      bool: {
        filter: [
          {
            bool: {
              should: [
                { range: { dateBegin: { lte: '1620-12-31' } } },
                { bool: { must_not: [{ exists: { field: 'dateBegin' } }], filter: [{ range: { dateEnd: { lte: '1620-12-31' } } }] } },
              ],
              minimum_should_match: 1,
            },
          },
          {
            bool: {
              should: [
                { range: { dateEnd: { gte: '1620-01-01' } } },
                { bool: { must_not: [{ exists: { field: 'dateEnd' } }], filter: [{ range: { dateBegin: { gte: '1620-01-01' } } }] } },
              ],
              minimum_should_match: 1,
            },
          },
        ],
      },
    });
  });
});
