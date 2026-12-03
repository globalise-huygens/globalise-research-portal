import type { QueryDslQueryContainer } from '@elastic/elasticsearch/lib/api/types';

/**
 * The names with a word that starts with the text; for more words, the names in which they follow
 * each other and the last word starts a word. `title` holds every spelling of a record.
 *
 * One word is a prefix query, which finds every name. `match_phrase_prefix` only looks at the
 * first words in the alphabet that start with the text (`max_expansions`): with its usual 50, or
 * with 200, `wil` found 54 of the 20,551 persons called Willem. For more words it is the only
 * query that keeps them in order, so there it gets room for 10,000.
 */
export function toNameQuery(text: string, field = 'title'): QueryDslQueryContainer {
  const typed = text.trim();
  return /\s/.test(typed)
    ? { match_phrase_prefix: { [field]: { query: typed, max_expansions: 10000 } } }
    : { prefix: { [field]: { value: typed.toLowerCase() } } };
}
