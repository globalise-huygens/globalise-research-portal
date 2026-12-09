import type { QueryDslQueryContainer } from '@elastic/elasticsearch/lib/api/types';
import { rewriteWildcards } from '../utils/wildcards';
import { escapeRegex } from './escapeRegex';

/*
 * A field that holds several values as one, with a separator between them: the settlements that a
 * document was sent from, as `Batavia,Surat`. A value is found in every joined value that it is
 * a part of, and counted with each of them.
 */

type Query = QueryDslQueryContainer;
type Counted = { value: string; count: number };

/**
 * What has the value in the field as one of its parts: alone, first, last or in between. With
 * `isPattern` the value is a wildcard pattern, of which `*` and `?` stand for letters of one
 * part: `b*n` is Bengalen, and not `Batavia,Ceylon`. That is why this is a regular expression,
 * in which a wildcard can be kept from the separator, which is one character.
 */
export function hasPart(field: string, value: string, separator: string, { isPattern = false } = {}): Query {
  const between = escapeRegex(separator);
  const letter = `[^${between}]`;
  const part = isPattern ? rewriteWildcards(value, { any: `${letter}*`, one: letter, text: escapeRegex }) : escapeRegex(value);
  return { regexp: { [field]: { value: `(.*${between})?${part}(${between}.*)?`, case_insensitive: true } } };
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
