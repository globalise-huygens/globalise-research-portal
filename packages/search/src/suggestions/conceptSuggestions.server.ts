import type { Client } from '@elastic/elasticsearch';
import type { AggregationsStringTermsAggregate, AggregationsStringTermsBucket } from '@elastic/elasticsearch/lib/api/types';
import { escapeRegex } from '../elasticsearch/escapeRegex';
import { createTimedCache, oneHour } from '../elasticsearch/timedCache';
import type { ConceptPaths } from '../fields/fieldRegistry';
import { toLevels, toTextField } from '../hierarchy/paths';
import countDocuments, { toTotal } from './countDocuments.server';
import { findDutchLabels } from './dutchLabels.server';
import { findMatchingName, matchScore } from './matchScore';
import { toNameQuery } from './nameQuery';
import { toPill } from './pillText';
import type { FoundSuggestion, Hierarchy, HierarchyNode } from './suggestionTypes';

const thesaurus = 'thesaurus-objects';
// The index with the persons, whose ways to concepts say how many persons a concept has
const personsIndex = 'person-objects';
const idPrefix = 'thesaurus:';

// The thesaurus is asked for more concepts than are counted, and more are counted than are shown.
// A concept with many labels is far down the answer of the index, also when one of its labels is
// the text: the ones whose label fits the text best are counted, and of those the ones that a
// document or person has are shown
const found = 50;
const minimumCandidates = 10;
const candidatesPerShown = 2;
// As many concepts as fit in the pattern of one aggregation: Elasticsearch takes 1,000 characters
const conceptsPerPattern = 20;
// How long the suggestions wait for the Dutch labels, in milliseconds
const patienceForDutch = 200;
const maxUnused = 3;
const maxNarrower = 8;

// A concept by its id in the thesaurus: the last part of its record id. The ways of the documents
// name a concept by it, those of the persons with `thesaurus:` before it
type Concept = {
  uuid: string;
  label: string;
  names: string[];
};

type Counts = {
  documents: number;
  persons?: number;
};

// Where a concept sits in the paths of a field: the concepts above it, one list per path with the
// top first, and the concepts right below it, with in how many documents or persons they occur
type Place = {
  paths: string[][];
  children: Map<string, number>;
};

export type ConceptField = {
  // The name of the field in the registry
  name: string;
  // The fields of the indexes where the concepts of this field sit, with their broader concepts
  paths: readonly ConceptPaths[];
};

/**
 * The concepts with a label that starts with the text, or has a word that does, with where each
 * sits in the hierarchy. A concept that no document and no person has is left out, because a
 * search for it finds nothing; with `keepUnused` a few of them follow the others, marked as known
 * to the thesaurus only. Without a text: the top of the hierarchy of the field, as a way in.
 */
export async function findConcepts(
  elastic: Client, field: ConceptField, text: string, { size, keepUnused }: { size: number; keepUnused: boolean },
): Promise<FoundSuggestion[]> {
  if (!text.trim()) {
    return findTopConcepts(elastic, field, size);
  }
  const result = await elastic.search<{ title?: string[]; label?: string }>({
    index: thesaurus,
    size: found,
    _source: ['title', 'label'],
    query: toNameQuery(text),
  });
  const scored = result.hits.hits
    .map((hit) => toConcept(hit._id!, hit._source ?? {}))
    .map((concept) => ({ concept, score: matchScore([concept.label, ...concept.names], text) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(minimumCandidates, size * candidatesPerShown));
  const concepts = scored.map(({ concept }) => concept);
  const uuids = concepts.map(({ uuid }) => uuid);
  // The Dutch labels are asked for at once, so that they are there when the counts are
  const [counts, places, dutch] = await Promise.all([
    countConcepts(elastic, field, concepts),
    findPlaces(elastic, field, uuids),
    findDutchLabels(uuids, patienceForDutch),
  ]);

  const counted = scored
    .map((candidate, position) => ({ ...candidate, counts: counts[position] }))
    .sort((a, b) => b.score - a.score || total(b.counts) - total(a.counts));
  const used = counted.filter((candidate) => total(candidate.counts) > 0).slice(0, size);
  const unused = keepUnused ? counted.filter((candidate) => total(candidate.counts) === 0).slice(0, maxUnused) : [];
  const shown = [...used, ...unused];

  const labels = await findLabels(elastic, shown.flatMap(({ concept }) => places.get(concept.uuid)!.paths.flat()));
  return shown.map(({ concept, counts }) => {
    const { paths, children } = places.get(concept.uuid)!;
    return toSuggestion(field, concept, counts, labels, { paths, hasNarrower: children.size > 0, text, dutch });
  });
}

/**
 * The concepts above and below a concept, each with its counts, so that a whole group or a more
 * specific concept can be searched instead. Only concepts that a document or person has are
 * listed: the hierarchy is read from their paths, the thesaurus index has none (DECISIONS.md, task 5).
 */
export async function getConceptHierarchy(elastic: Client, field: ConceptField, id: string): Promise<Hierarchy | undefined> {
  const uuid = toUuid(id);
  const place = (await findPlaces(elastic, field, [uuid])).get(uuid)!;
  const broaderIds = [...new Set(place.paths.flat())];
  const narrowerIds = [...place.children].sort(([, a], [, b]) => b - a).slice(0, maxNarrower).map(([child]) => child);

  const [labels, placesBelow] = await Promise.all([
    findLabels(elastic, [uuid, ...broaderIds, ...narrowerIds]),
    findPlaces(elastic, field, narrowerIds),
  ]);
  const self = labels.get(uuid);
  if (!self) {
    return undefined;
  }
  const toConcepts = (uuids: string[]) => uuids.flatMap((known) => labels.get(known) ?? []);
  const concepts = [self, ...toConcepts(broaderIds), ...toConcepts(narrowerIds)];
  // Only for concepts that the thesaurus index has: an id from a request is not fetched unseen
  const [counted, dutch] = await Promise.all([
    countConcepts(elastic, field, concepts),
    findDutchLabels(concepts.map((concept) => concept.uuid), patienceForDutch),
  ]);
  const counts = new Map(concepts.map((concept, position) => [concept.uuid, counted[position]]));

  const suggest = (concept: Concept, paths: string[][], hasNarrower: boolean) =>
    toSuggestion(field, concept, counts.get(concept.uuid)!, labels, { paths, hasNarrower, dutch });
  // A broader concept is shown with the concepts above it on the first path it is on
  const pathAbove = (broader: string) => {
    const path = place.paths.find((candidate) => candidate.includes(broader)) ?? [];
    return path.slice(0, path.indexOf(broader));
  };
  const pathToSelf = [...(place.paths[0] ?? []), uuid];
  const isUsed = ({ documents = 0, persons = 0 }: FoundSuggestion) => documents + persons > 0;

  return {
    of: suggest(self, place.paths, place.children.size > 0),
    broader: toConcepts(broaderIds).map((concept) => suggest(concept, [pathAbove(concept.uuid)], true)).filter(isUsed),
    narrower: toConcepts(narrowerIds)
      .map((concept) => suggest(concept, [pathToSelf], placesBelow.get(concept.uuid)!.children.size > 0))
      .filter(isUsed),
  };
}

// The concepts at the top of the paths of a field, the most used first
async function findTopConcepts(elastic: Client, field: ConceptField, size: number): Promise<FoundSuggestion[]> {
  const buckets = await aggregatePaths(elastic, field, '[^|/]+');
  const weights = new Map<string, number>();
  buckets.forEach(({ key, count }) => weights.set(toUuid(key), Math.max(weights.get(toUuid(key)) ?? 0, count)));
  const top = [...weights].sort(([, a], [, b]) => b - a).slice(0, size).map(([uuid]) => uuid);

  const labels = await findLabels(elastic, top);
  const concepts = top.flatMap((uuid) => labels.get(uuid) ?? []);
  const [counts, dutch] = await Promise.all([countConcepts(elastic, field, concepts), findDutchLabels(top, patienceForDutch)]);
  return concepts
    .map((concept, position) => toSuggestion(field, concept, counts[position], labels, { hasNarrower: true, dutch }))
    .filter(({ documents = 0, persons = 0 }) => documents + persons > 0);
}

function toSuggestion(
  field: ConceptField, concept: Concept, counts: Counts, labels: Map<string, Concept>,
  { paths = [], hasNarrower = false, text = '', dutch }: {
    paths?: string[][]; hasNarrower?: boolean; text?: string; dutch: Map<string, string>;
  },
): FoundSuggestion {
  const toNodes = (path: string[]): HierarchyNode[] =>
    path.flatMap((uuid) => (labels.has(uuid) ? [{ id: toId(uuid), label: labels.get(uuid)!.label }] : []));

  return {
    field: field.name,
    id: toId(concept.uuid),
    label: concept.label,
    also: toOtherLabel(concept, text, dutch.get(concept.uuid)),
    ...counts,
    ...(total(counts) === 0 && { thesaurusOnly: true }),
    paths: paths.map(toNodes).filter((path) => path.length > 0),
    hasNarrower,
  };
}

/**
 * The label to show next to the preferred one, which is in English: the Dutch one. When neither
 * shows what was typed, the label that matched it is shown instead, so that it is clear why the
 * concept is suggested.
 */
function toOtherLabel({ label, names }: Concept, text: string, dutchLabel: string | undefined): string | undefined {
  const isSame = (name: string) => name.toLowerCase() === label.toLowerCase();
  if (text && matchScore([label, dutchLabel ?? ''], text) === 0) {
    return findMatchingName(names.filter((name) => !isSame(name)), text) ?? dutchLabel;
  }
  return dutchLabel && !isSame(dutchLabel) ? dutchLabel : undefined;
}

// How many documents and persons a search for each concept finds, in this field
async function countConcepts(elastic: Client, field: ConceptField, concepts: Concept[]): Promise<Counts[]> {
  const personFields = field.paths.filter(({ index }) => index === personsIndex).map((paths) => toTextField(paths.field));
  const [documents, persons] = await Promise.all([
    countDocuments(elastic, concepts.map(({ uuid, label }) => toPill(field.name, toId(uuid), label))),
    personFields.length > 0 ? countPersons(elastic, personFields, concepts) : undefined,
  ]);
  return concepts.map((_, position) => ({ documents: documents[position], ...(persons && { persons: persons[position] }) }));
}

const countedPersons = createTimedCache({ maxAge: oneHour, maxEntries: 5000, maxKeyLength: 300 });

async function countPersons(elastic: Client, fields: string[], concepts: Concept[]): Promise<number[]> {
  const uncounted: string[] = [];
  let counted: Promise<number[]> | undefined;
  const countAll = async () => {
    const { responses } = await elastic.msearch({
      searches: uncounted.flatMap((uuid) => [{ index: personsIndex }, {
        size: 0,
        track_total_hits: true,
        // Anywhere in a way: the persons with the concept, or with a concept below it
        query: { bool: { should: fields.map((name) => ({ match_phrase: { [name]: toId(uuid) } })), minimum_should_match: 1 } },
      }]),
    });
    return responses.map(toTotal);
  };

  return Promise.all(concepts.map(({ uuid }) => countedPersons(`${fields.join()}|${uuid}`, async () => {
    const position = uncounted.push(uuid) - 1;
    await Promise.resolve();
    counted ??= countAll();
    return (await counted)[position];
  })));
}

// Where each concept sits in the paths of the field. A path in the index is `a|b|c`, from broad to
// narrow, and its `.tree` field has every start of it: `a`, `a|b`, `a|b|c`
async function findPlaces(elastic: Client, field: ConceptField, uuids: string[]): Promise<Map<string, Place>> {
  const places = new Map(uuids.map((uuid) => [uuid, { paths: [] as string[][], children: new Map<string, number>() }]));
  if (uuids.length === 0) {
    return places;
  }
  // A path that ends in one of the concepts, or one step below it
  const patterns = toChunks(uuids, conceptsPerPattern)
    .map((chunk) => `(.*[|:])?(${chunk.map(escapeRegex).join('|')})(\\|[^|/]+)?`);
  const buckets = (await Promise.all(patterns.map((pattern) => aggregatePaths(elastic, field, pattern)))).flat();
  buckets.forEach(({ key, count }) => {
    const path = toLevels(key).map(toUuid);
    const last = path[path.length - 1];
    const above = path.slice(0, -1);
    const place = places.get(last);
    if (place && !place.paths.some((known) => known.join() === above.join())) {
      place.paths.push(above);
    }
    const parent = places.get(above[above.length - 1]);
    if (parent) {
      parent.children.set(last, Math.max(parent.children.get(last) ?? 0, count));
    }
  });
  return places;
}

async function aggregatePaths(elastic: Client, field: ConceptField, include: string): Promise<{ key: string; count: number }[]> {
  if (field.paths.length === 0) {
    return [];
  }
  const { responses } = await elastic.msearch({
    searches: field.paths.flatMap(({ index, field: name }) => [{ index }, {
      size: 0,
      aggs: { paths: { terms: { field: name, size: 2000, include } } },
    }]),
  });
  return responses.flatMap((response) => {
    // A search that failed is a failure, not a concept without a place
    if ('error' in response) {
      throw new Error(`The paths of the concepts could not be read: ${response.error.reason ?? 'unknown reason'}`);
    }
    const aggregations = 'aggregations' in response ? response.aggregations : undefined;
    const buckets = (aggregations?.paths as AggregationsStringTermsAggregate | undefined)?.buckets as AggregationsStringTermsBucket[] | undefined;
    return (buckets ?? []).map((bucket) => ({ key: bucket.key as string, count: bucket.doc_count }));
  });
}

const keptLabels = createTimedCache({ maxAge: oneHour, maxEntries: 20000, maxKeyLength: 100 });

// The labels of concepts by their id in the paths. A concept that the thesaurus index does not have is left out
async function findLabels(elastic: Client, uuids: string[]): Promise<Map<string, Concept>> {
  const unknown: string[] = [];
  let found: Promise<Map<string, Concept>> | undefined;
  const findAll = async () => {
    const result = await elastic.search<{ title?: string[]; label?: string }>({
      index: thesaurus,
      size: unknown.length,
      _source: ['title', 'label'],
      query: { ids: { values: unknown.map(toId) } },
    });
    return new Map(result.hits.hits.map((hit) => {
      const concept = toConcept(hit._id!, hit._source ?? {});
      return [concept.uuid, concept];
    }));
  };

  const concepts = await Promise.all([...new Set(uuids)].map((uuid) => keptLabels(uuid, async () => {
    unknown.push(uuid);
    await Promise.resolve();
    found ??= findAll();
    return (await found).get(uuid);
  })));
  return new Map(concepts.flatMap((concept) => (concept ? [[concept.uuid, concept] as const] : [])));
}

function toConcept(id: string, { title = [], label }: { title?: string[]; label?: string }): Concept {
  return { uuid: toUuid(id), label: label ?? title[0] ?? id, names: title };
}

const toUuid = (id: string) => id.slice(id.lastIndexOf(':') + 1);
const toId = (uuid: string) => `${idPrefix}${uuid}`;

const total = ({ documents, persons = 0 }: Counts) => documents + persons;

function toChunks<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, chunk) => items.slice(chunk * size, (chunk + 1) * size));
}
