import { describe, expect, it } from 'vitest';
import { atOrBelowQuery, itselfQuery, namesRecordQuery, toTreeQuery } from './pathQueries';

describe(atOrBelowQuery.name, () => {
  it('finds what has a way that starts as the way to a level: the level, and all below it', () => {
    expect(atOrBelowQuery('place.tree', ['place:a|place:b', 'place:c'])).toEqual({ terms: { 'place.tree': ['place:a|place:b', 'place:c'] } });
  });
});

describe(itselfQuery.name, () => {
  it('finds the way to a level that is not followed by the way to a level below it', () => {
    const level = { match: { query: 'a|b', analyzer: 'keyword' } };

    expect(itselfQuery('personOccupation.tree', 'a|b')).toEqual({
      intervals: {
        'personOccupation.tree': {
          match: {
            query: 'a|b',
            // Not split into its levels again: the index has the way as one word
            analyzer: 'keyword',
            filter: { not_contained_by: { all_of: { ordered: true, max_gaps: 0, intervals: [level, { prefix: { prefix: 'a|b|' } }] } } },
          },
        },
      },
    });
  });
});

describe(toTreeQuery.name, () => {
  it('is one filter for the ticked levels', () => {
    expect(toTreeQuery('place.tree', ['a', 'b|c'])).toEqual(atOrBelowQuery('place.tree', ['a', 'b|c']));
  });

  it('is the level itself for the row of a level itself', () => {
    expect(toTreeQuery('place.tree', ['a|b|'])).toEqual(itselfQuery('place.tree', 'a|b'));
  });

  it('finds what fits any of the ticked rows', () => {
    expect(toTreeQuery('place.tree', ['a', 'b|', 'c|'])).toEqual({
      bool: {
        should: [atOrBelowQuery('place.tree', ['a']), itselfQuery('place.tree', 'b'), itselfQuery('place.tree', 'c')],
        minimum_should_match: 1,
      },
    });
  });
});

describe(namesRecordQuery.name, () => {
  it('finds a record at any level of a way, in the field with the ways as text', () => {
    expect(namesRecordQuery('place.tree', 'place:GLOB2_894')).toEqual({ match_phrase: { place: 'place:GLOB2_894' } });
    expect(namesRecordQuery('conceptPath.tree', 'thesaurus:abc')).toEqual({ match_phrase: { conceptPath: 'thesaurus:abc' } });
  });
});
