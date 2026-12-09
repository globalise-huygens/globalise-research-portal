import { parseSearchQuery } from '../fields/parseSearchQuery';
import type { Client } from '@elastic/elasticsearch';
import { searchTogether } from '../elasticsearch/requestSize.server';
import { createTimedCache, oneHour } from '../elasticsearch/timedCache';
import { documentsIndex } from '../fields/tabs';
import compileQuery from '../indices/documents/compileQuery.server';
import resolveQuery from '../indices/resolveQuery.server';
import type { ResolvedQuery } from '../indices/resolvedQuery';


const cached = createTimedCache({ maxAge: oneHour, maxEntries: 5000, maxKeyLength: 300 });

/**
 * How many documents each query finds: a pill as it is written, `@{person|…|…}` or `event:Payment`.
 * The queries are compiled as the search compiles them, so the number is what picking the
 * suggestion will find. A query that can't be read or compiled counts as 0, and so does one that
 * is too large for the search server: the broadest group of concepts, with hundreds below it.
 *
 * `known` is what the pills refer to, for a caller that has it already: the names of the records
 * it found. Without it each pill is looked up, as the search does.
 */
export default function countDocuments(elastic: Client, sources: readonly string[], known?: ResolvedQuery): Promise<number[]> {
  // The queries that are not counted yet join one request, which is sent when all have joined
  const uncounted: string[] = [];
  let counted: Promise<number[]> | undefined;

  return Promise.all(sources.map((source) => cached(source, async () => {
    const position = uncounted.push(source) - 1;
    await Promise.resolve();
    counted ??= countAll(elastic, uncounted, known);
    return (await counted)[position];
  })));
}

// `known`: what the pills refer to, when the caller has looked that up already
async function countAll(elastic: Client, sources: string[], known?: ResolvedQuery): Promise<number[]> {
  const queries = await Promise.all(sources.map(async (source) => {
    const { query } = parseSearchQuery(source);
    return query ? compileQuery(query, { resolved: known ?? await resolveQuery(elastic, query) }) : null;
  }));
  const countable = queries.flatMap((query, index) => (query ? [{ query, index }] : []));
  if (countable.length === 0) {
    return sources.map(() => 0);
  }
  const responses = await searchTogether(elastic, countable.map(({ query }) => [{ index: documentsIndex }, { size: 0, track_total_hits: true, query }]));
  const counts = sources.map(() => 0);
  countable.forEach(({ index }, position) => {
    counts[index] = toTotal(responses[position]);
  });
  return counts;
}

/**
 * The number of hits of one search of an `_msearch`. Elasticsearch answers a search that failed
 * with an error in its place; that is a failure here, so that it is not shown, and not kept, as
 * "nothing found". A search that was not sent (`searchTogether`) has no answer, and no hits.
 */
export function toTotal(response: unknown): number {
  const { error, hits } = (response ?? {}) as { error?: { reason?: string }; hits?: { total?: number | { value: number } } };
  if (error) {
    throw new Error(`A count failed: ${error.reason ?? 'unknown reason'}`);
  }
  return typeof hits?.total === 'number' ? hits.total : hits?.total?.value ?? 0;
}
