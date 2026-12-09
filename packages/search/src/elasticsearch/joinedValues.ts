import { escapePattern } from '@knaw-huc/searchfield';
import type { QueryDslQueryContainer } from '@elastic/elasticsearch/lib/api/types';

/*
 * A field that holds several values as one, with a separator between them: the settlements that a
 * document was sent from, as `Batavia,Surat`. A value is found in every joined value that it is
 * a part of, and counted with each of them.
 */

type Query = QueryDslQueryContainer;
type Counted = { value: string; count: number };

/**
 * What has the value in the field as one of its parts: alone, first, last or in between. With
 * `isPattern` the value is a wildcard pattern, which is not escaped.
 */
export function hasPart(field: string, value: string, separator: string, { isPattern = false } = {}): Query {
  const part = isPattern ? value : escapePattern(value);
  const before = `*${escapePattern(separator)}`;
  const after = `${escapePattern(separator)}*`;
  const wildcard = (pattern: string): Query => ({ wildcard: { [field]: { value: pattern, case_insensitive: true } } });
  return {
    bool: {
      should: [
        isPattern ? wildcard(part) : { term: { [field]: { value, case_insensitive: true } } },
        wildcard(`${part}${after}`),
        wildcard(`${before}${part}`),
        wildcard(`${before}${part}${after}`),
      ],
      minimum_should_match: 1,
    },
  };
}

/** The parts of the counted values, each with the number of all the values that it is a part of */
export function countParts(counted: readonly Counted[], separator: string): Counted[] {
  const counts = new Map<string, number>();
  for (const { value, count } of counted) {
    for (const part of new Set(value.split(separator).map((name) => name.trim()).filter(Boolean))) {
      counts.set(part, (counts.get(part) ?? 0) + count);
    }
  }
  return [...counts].map(([value, count]) => ({ value, count }));
}
