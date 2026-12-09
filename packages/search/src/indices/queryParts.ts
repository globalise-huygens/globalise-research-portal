import type { TreeQuery } from '@knaw-huc/searchfield';
import type { QueryDslQueryContainer } from '@elastic/elasticsearch/lib/api/types';
import { toPillValue, type PillValue } from './pills';

type Query = QueryDslQueryContainer;

/** What the compilers of the indexes share: small parts of an Elasticsearch query */

export const noMatch: Query = { match_none: {} };

export function oneOf(queries: Query[]): Query {
  if (queries.length === 0) {
    return noMatch;
  }
  return queries.length === 1 ? queries[0] : { bool: { should: queries, minimum_should_match: 1 } };
}

/** A boost on a pill, whatever the pill is compiled to */
export function boosted(query: Query, boost: number | undefined): Query {
  return boost === undefined ? query : { bool: { must: [query], boost } };
}

/**
 * A query that finds the same, but of which the index marks nothing as a hit: it marks what a
 * query asks for, not what it excludes, so the query is excluded twice. For a part that says
 * which documents are meant and not which words, such as "has a translation".
 */
export function unmarked(query: Query): Query {
  return { bool: { must_not: [{ bool: { must_not: [query] } }] } };
}

/** A term of only punctuation (`peper - nagelen`) is no word in the index, so it would match nothing */
export function hasWords(query: TreeQuery): boolean {
  return query.type !== 'term' || /[\p{L}\p{N}]/u.test(query.value);
}

/** The indexes hold their words in small letters, and a word with a wildcard or a `~` is not analysed */
export const lower = (value: string) => value.toLowerCase();

/** A regular expression in small letters, but for what follows a `\`: `\S` is not `\s` */
export const lowerPattern = (pattern: string) => pattern.replace(/\\.|[^\\]+/gs, (part) => (part.startsWith('\\') ? part : lower(part)));

type PatternQuery = Extract<TreeQuery, { type: 'regex' | 'prefix-wildcard' | 'wildcard' | 'fuzzy' }>;

/** A word that is a pattern, in a field: a regular expression, a wildcard, or a word with a `~` */
export function patternQuery(field: string, query: PatternQuery): Query {
  switch (query.type) {
    case 'regex':
      return { regexp: { [field]: { value: lowerPattern(query.value), boost: query.boost } } };
    case 'prefix-wildcard':
      return { prefix: { [field]: { value: lower(query.value), boost: query.boost } } };
    case 'wildcard':
      return { wildcard: { [field]: { value: lower(query.value), boost: query.boost } } };
    case 'fuzzy':
      return { fuzzy: { [field]: { value: lower(query.value), fuzziness: query.distance, boost: query.boost } } };
  }
}

/** A field over the parts of its value: `settlement:(Ternate OR Ambon)` is either settlement */
export function distribute(clause: TreeQuery, toQuery: (value: PillValue) => Query): Query {
  switch (clause.type) {
    case 'and':
      return { bool: { must: clause.clauses.map((part) => distribute(part, toQuery)) } };
    case 'or':
      return oneOf(clause.clauses.map((part) => distribute(part, toQuery)));
    case 'not':
      return { bool: { must_not: [distribute(clause.clause, toQuery)] } };
    default: {
      const value = toPillValue(clause);
      return value ? toQuery(value) : noMatch;
    }
  }
}
