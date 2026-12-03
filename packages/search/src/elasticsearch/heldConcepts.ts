import type { Client } from '@elastic/elasticsearch';
import type {
  AggregationsStringTermsAggregate, AggregationsStringTermsBucket, MappingRuntimeFields,
} from '@elastic/elasticsearch/lib/api/types';
import { toThesaurusId } from '../hierarchy/thesaurusRecords';
import { createTimedCache, oneHour } from './timedCache';

/** The values of a field of concepts, by the id of their concept in the thesaurus */
export type HeldConcepts = ReadonlyMap<string, readonly string[]>;

/** Every value of a field is asked for: the largest field, the concepts themselves, has 9,336 */
export const maxConceptValues = 50000;

type ConceptIndex = {
  esIndex: string;
  runtimeMappings?: MappingRuntimeFields;
};

/**
 * The concepts that a field of an index holds, as it holds them. A broad concept has thousands of
 * concepts below it in the thesaurus, and a field has a few of them. A search asks for those few:
 * a request with all of them, under both their addresses, is larger than the search server takes
 * (1 MB). Kept for ten minutes: a concept that is new in a field is found after that.
 */
export function findHeldConcepts(elastic: Client, { esIndex, runtimeMappings }: ConceptIndex, field: string): Promise<HeldConcepts> {
  return kept(`${esIndex}|${field}`, async () => {
    const result = await elastic.search({
      index: esIndex,
      size: 0,
      runtime_mappings: runtimeMappings,
      aggs: { values: { terms: { field, size: maxConceptValues } } },
    });
    const buckets = (result.aggregations?.values as AggregationsStringTermsAggregate).buckets as AggregationsStringTermsBucket[];
    return toHeldConcepts(buckets.map((bucket) => bucket.key as string));
  });
}

/** The values of a field by their concept. A concept can be there under more than one address */
export function toHeldConcepts(values: Iterable<string>): HeldConcepts {
  const held = new Map<string, string[]>();
  for (const value of values) {
    const id = toThesaurusId(value);
    held.set(id, [...(held.get(id) ?? []), value]);
  }
  return held;
}

/** The values that a field holds of these concepts */
export function toHeldValues(held: HeldConcepts, concepts: Iterable<string>): string[] {
  return [...concepts].flatMap((id) => held.get(id) ?? []);
}

const kept = createTimedCache({ maxAge: oneHour / 6, maxEntries: 100, maxKeyLength: 200 });
