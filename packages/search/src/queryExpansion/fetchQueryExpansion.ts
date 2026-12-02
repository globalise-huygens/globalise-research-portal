import type { QueryExpansions } from '../indices/indexTypes';

const url = 'https://kweepeer.globalise.nl';

// The search waits for the variants, so it must not wait long for a service that doesn't answer
const timeout = 5000;

const INCLUDED_MODULES = 'embeddings,inthislex';

// The word embeddings give the ten nearest words for anything, also for a word they don't know.
// On 2 December 2026 the neighbours of real words scored 0.6 to 0.96, and those of a made-up word 0.3
const minimumScore = 0.5;

export type QueryExpansion = {
  original_query: string;
  query: string;
  query_expansion_template: string;
  terms: Record<string, SourceExpansion[]>;
};

export type SourceExpansion = {
  expansions: string[];
  // One per expansion, for a source that scores them
  scores?: number[];
  source_id: string;
  source_name: string;
};

const noExpansion = (query: string): QueryExpansion =>
  ({ original_query: query, query, query_expansion_template: query, terms: {} });

/**
 * The spelling variants of words and phrases, from kweepeer. Kweepeer reads a query in its own way,
 * and takes `person:coen` for two words, so it gets the words and phrases only, never the query as
 * written. Without the service the words have no variants, and are searched as written.
 */
export default async function fetchQueryExpansion(terms: string[]): Promise<QueryExpansion> {
  const query = terms.map((term) => (/\s/.test(term) ? `"${term.replaceAll('"', '')}"` : term)).join(' ');
  if (!query) {
    return noExpansion(query);
  }

  try {
    const result = await fetch(`${url}?q=${encodeURIComponent(query)}&include=${INCLUDED_MODULES}`, {
      signal: AbortSignal.timeout(timeout),
    });
    if (!result.ok) {
      throw new Error(`Failed to obtain query expansions for: ${query}`);
    }
    return keepVariants(await result.json() as QueryExpansion, terms);
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  catch (e: unknown) {
    return noExpansion(query);
  }
}

// Kweepeer may answer with more than was asked. Keeps the terms that were asked, and of those the
// variants that score well enough, and the sources that have any left
function keepVariants(queryExpansion: QueryExpansion, terms: string[]): QueryExpansion {
  const asked = new Set(terms.map((term) => term.toLowerCase()));
  const kept = Object.entries(queryExpansion.terms)
    .filter(([term]) => asked.has(term.toLowerCase()))
    .map(([term, sources]) => [term, sources.map(keepGoodScores).filter((source) => source.expansions.length > 0)] as const)
    .filter(([, sources]) => sources.length > 0);
  return { ...queryExpansion, terms: Object.fromEntries(kept) };
}

function keepGoodScores(source: SourceExpansion): SourceExpansion {
  const scores = source.scores ?? [];
  if (scores.length !== source.expansions.length) {
    return source;
  }
  const isGood = (_: unknown, index: number) => scores[index] >= minimumScore;
  return { ...source, expansions: source.expansions.filter(isGood), scores: scores.filter(isGood) };
}

/** Every variant per word or phrase: what is searched as long as the user deselects none */
export function toAllExpansions(queryExpansion: QueryExpansion): QueryExpansions {
  return Object.fromEntries(Object.entries(queryExpansion.terms).map(([term, sources]) =>
    [term, [...new Set(sources.flatMap((source) => source.expansions))].sort()]));
}
