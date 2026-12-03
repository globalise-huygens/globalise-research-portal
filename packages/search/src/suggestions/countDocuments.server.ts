import { getQuery } from '@knaw-huc/searchfield';
import type { Client } from '@elastic/elasticsearch';
import { createTimedCache, oneHour } from '../elasticsearch/timedCache';
import { fieldRegistry } from '../fields/fieldRegistry';
import compileQuery from '../indices/documents/compileQuery.server';
import resolveQuery from '../indices/documents/resolveQuery.server';
import type { ResolvedQuery } from '../indices/documents/resolvedQuery';

const documents = 'documents';

const cached = createTimedCache({ maxAge: oneHour, maxEntries: 5000, maxKeyLength: 300 });

/**
 * How many documents each query finds: a pill as it is written, `@{person|…|…}` or `event:Payment`.
 * The queries are compiled as the search compiles them, so the number is what picking the
 * suggestion will find. A query that can't be read or compiled counts as 0.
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
    const { query } = getQuery(source, { fields: fieldRegistry });
    return query ? compileQuery(query, { resolved: known ?? await resolveQuery(elastic, query) }) : null;
  }));
  const countable = queries.flatMap((query, index) => (query ? [{ query, index }] : []));
  if (countable.length === 0) {
    return sources.map(() => 0);
  }
  const { responses } = await elastic.msearch({
    searches: countable.flatMap(({ query }) => [{ index: documents }, { size: 0, track_total_hits: true, query }]),
  });
  const counts = sources.map(() => 0);
  countable.forEach(({ index }, position) => {
    counts[index] = toTotal(responses[position]);
  });
  return counts;
}

/**
 * The number of hits of one search of an `_msearch`. Elasticsearch answers a search that failed
 * with an error in its place; that is a failure here, so that it is not shown, and not kept, as
 * "nothing found".
 */
export function toTotal(response: unknown): number {
  const { error, hits } = response as { error?: { reason?: string }; hits?: { total?: number | { value: number } } };
  if (error) {
    throw new Error(`A count failed: ${error.reason ?? 'unknown reason'}`);
  }
  return typeof hits?.total === 'number' ? hits.total : hits?.total?.value ?? 0;
}
