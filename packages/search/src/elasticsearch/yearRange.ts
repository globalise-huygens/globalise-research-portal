import type { QueryDslQueryContainer } from '@elastic/elasticsearch/lib/api/types';

type Query = QueryDslQueryContainer;

/**
 * What has dates, from the field `start` to the field `end`, that overlap the years `from` to `to`.
 * `orOneDate`: also what has only a first or only a last date, which then stands for both. The
 * records can have one of the two; the documents always have both.
 */
export function overlapsYears(start: string, end: string, from: number, to: number, { orOneDate = false } = {}): Query {
  const startsBefore = (field: string): Query => ({ range: { [field]: { lte: `${toYear(to)}-12-31` } } });
  const endsAfter = (field: string): Query => ({ range: { [field]: { gte: `${toYear(from)}-01-01` } } });
  return {
    bool: {
      filter: orOneDate
        ? [orWithout(start, startsBefore(start), startsBefore(end)), orWithout(end, endsAfter(end), endsAfter(start))]
        : [startsBefore(start), endsAfter(end)],
    },
  };
}

// `query`, or for what has no value in `field`: `otherwise`
function orWithout(field: string, query: Query, otherwise: Query): Query {
  const withoutField: Query = { bool: { must_not: [{ exists: { field } }], filter: [otherwise] } };
  return { bool: { should: [query, withoutField], minimum_should_match: 1 } };
}

const toYear = (year: number) => String(year).padStart(4, '0');
