import type { QueryDslQueryContainer } from '@elastic/elasticsearch/lib/api/types';

/** Documents whose dates, from the field `start` to the field `end`, overlap the years `from` to `to` */
export function overlapsYears(start: string, end: string, from: number, to: number): QueryDslQueryContainer {
  return {
    bool: {
      filter: [
        { range: { [start]: { lte: `${toYear(to)}-12-31` } } },
        { range: { [end]: { gte: `${toYear(from)}-01-01` } } },
      ],
    },
  };
}

const toYear = (year: number) => String(year).padStart(4, '0');
