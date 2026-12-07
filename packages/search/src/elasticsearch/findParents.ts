import type { Client } from '@elastic/elasticsearch';
import type { AggregationsStringTermsAggregate, AggregationsStringTermsBucket } from '@elastic/elasticsearch/lib/api/types';
import { recordsTabs, tabDefinitions } from '../fields/tabs';
import { toLevels } from '../hierarchy/paths';
import { toBatches } from '../utils/toBatches';
import { escapeRegex } from './escapeRegex';
import { searchTimeout } from './searchMessages';

const recordIndexes = recordsTabs.map((tab) => tabDefinitions[tab].index);

// As many ids as fit in the pattern of one aggregation: Elasticsearch takes 1,000 characters
const maxPatternLength = 900;
// More ways than the records of a page have
const maxWays = 10000;

/**
 * The records that each of these records is part of, by its id: the level above it in the ways to
 * it (hierarchy/paths.ts). A record holds the ways to the records that it names, not the way to
 * itself, so the ways to it are read from the records that name it, in every object index that
 * has `treeField`. A record that nothing names, or that is at the top of its ways, has none. When
 * the lookup fails no record has: it is one line of a result, which is worth showing without it.
 */
export default async function findParents(elastic: Client, treeField: string, ids: readonly string[]): Promise<Map<string, string[]>> {
  const patterns = toBatches(ids.map(escapeRegex), (id) => id.length + 1, maxPatternLength);
  const answers = await Promise.all(patterns.map((pattern) => elastic.search({
    index: recordIndexes,
    // An index that is being built again is not there for a moment
    ignore_unavailable: true,
    size: 0,
    timeout: searchTimeout,
    // The ways that end in one of the records
    aggs: { ways: { terms: { field: treeField, size: maxWays, include: `(.*\\|)?(${pattern.join('|')})` } } },
  }))).catch(() => []);

  const parents = new Map<string, Set<string>>();
  for (const answer of answers) {
    const buckets = (answer.aggregations?.ways as AggregationsStringTermsAggregate | undefined)?.buckets as AggregationsStringTermsBucket[] | undefined;
    for (const { key } of buckets ?? []) {
      const [above, id] = toLevels(key as string).slice(-2);
      if (id !== undefined) {
        parents.set(id, (parents.get(id) ?? new Set()).add(above));
      }
    }
  }
  return new Map([...parents].map(([id, above]) => [id, [...above]]));
}
