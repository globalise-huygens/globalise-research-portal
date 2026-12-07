import type { QueryDslQueryContainer } from '@elastic/elasticsearch/lib/api/types';
import { pathSeparator } from '../fields/facets';
import { toTextField, toTreeLevel } from './paths';

type Query = QueryDslQueryContainer;

/** Every level of a field is asked for: the largest field, the ways of the thesaurus itself, has 13,550 */
export const maxLevels = 50000;

/** What is at a level of the tree of a field (`place.tree`) or below it, by the way to the level */
export function atOrBelowQuery(treeField: string, paths: readonly string[]): Query {
  return { terms: { [treeField]: [...paths] } };
}

/**
 * What has a level itself as a value, and not only something below it. The index has no field
 * for that: the starts of a way are its levels, and a way through a level starts as the way to it
 * does. But they have their place in a way: the start with one more level comes right after it.
 * So the level itself is the way to it with nothing after it.
 */
export function itselfQuery(treeField: string, path: string): Query {
  const level = { match: { query: path, analyzer: 'keyword' } };
  const levelBelow = { prefix: { prefix: `${path}${pathSeparator}` } };
  return {
    intervals: {
      [treeField]: {
        match: {
          ...level.match,
          filter: { not_contained_by: { all_of: { ordered: true, max_gaps: 0, intervals: [level, levelBelow] } } },
        },
      },
    },
  };
}

/** The filter for the selected values of a tree: its levels with all below them, and the rows of a level itself */
export function toTreeQuery(treeField: string, values: readonly string[]): Query {
  const levels = values.map(toTreeLevel);
  const whole = levels.filter(({ itself }) => !itself).map(({ path }) => path);
  const queries = [
    ...(whole.length > 0 ? [atOrBelowQuery(treeField, whole)] : []),
    ...levels.filter(({ itself }) => itself).map(({ path }) => itselfQuery(treeField, path)),
  ];
  return queries.length === 1 ? queries[0] : { bool: { should: queries, minimum_should_match: 1 } };
}

/**
 * What names a record at any level of a way: the record itself, or something below it. `id` is
 * the id of the record as the ways have it (`place:GLOB2_894`, `thesaurus:…`) or an address of it
 * elsewhere. The field with the text of the ways has the ids as words, without their case.
 */
export function namesRecordQuery(treeField: string, id: string): Query {
  return { match_phrase: { [toTextField(treeField)]: id } };
}
