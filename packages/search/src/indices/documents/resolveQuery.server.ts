import type { TreeQuery } from '@knaw-huc/searchfield';
import type { Client } from '@elastic/elasticsearch';
import type {
  AggregationsStringTermsAggregate, AggregationsStringTermsBucket, QueryDslQueryContainer,
} from '@elastic/elasticsearch/lib/api/types';
import { type ConceptPaths, type DocumentsSearch, findField, type RecordIndex } from '../../fields/fieldRegistry';
import { toLookupKey, toPillValue, toRecordId, type PillValue } from './pills';
import type { ResolvedConcepts, ResolvedQuery } from './resolvedQuery';

type ConceptSearch = Extract<DocumentsSearch, { by: 'concept' }>;

// Enough to find every concept or record that a user means, and few enough for one query
const maxConcepts = 20;
const maxRecords = 20;
const maxNames = 200;
// More pills than anyone writes; a request with more is not a search
const maxLookups = 50;

const thesaurus = 'thesaurus-objects';
const pathSeparator = '|';

/**
 * Looks up what the pills of a query refer to in the reference data: the concepts with a label, with
 * their narrower concepts, and the spellings of records. The text of the documents holds concept
 * ids and words, not the labels and names that a user writes.
 */
export default async function resolveQuery(elastic: Client, query: TreeQuery): Promise<ResolvedQuery> {
  const lookups = collectLookups(query);
  if (lookups.concepts.length + lookups.names.length > maxLookups) {
    throw new Error(`A query can have at most ${maxLookups} pills that are looked up`);
  }
  const [concepts, names] = await Promise.all([
    Promise.all(lookups.concepts.map(async ({ key, search, value }) =>
      [key, await cached(`concept|${key}`, () => findConcepts(elastic, search, value))] as const)),
    Promise.all(lookups.names.map(async ({ key, records, value }) =>
      [key, await cached(`names|${key}`, () => findNames(elastic, records, value))] as const)),
  ]);
  return { concepts: Object.fromEntries(concepts), names: Object.fromEntries(names) };
}

type Lookups = {
  concepts: { key: string; search: ConceptSearch; value: PillValue }[];
  names: { key: string; records: RecordIndex; value: PillValue }[];
};

function collectLookups(query: TreeQuery, lookups: Lookups = { concepts: [], names: [] }): Lookups {
  const addPill = (field: string | undefined, value: PillValue | undefined) => {
    const search = field ? findField(field)?.search.documents : undefined;
    if (!field || !search || !value) {
      return;
    }
    const key = toLookupKey(field, value);
    if (search.by === 'concept') {
      lookups.concepts.push({ key, search, value });
    } else if (search.by === 'names' || (search.by === 'annotation' && search.records && !search.idToken && value.kind === 'record')) {
      lookups.names.push({ key, records: search.records!, value });
    }
  };

  // The values of a pill, through the brackets of `profession:(koopman OR soldaat)`
  const addValues = (field: string, clause: TreeQuery) => {
    if (clause.type === 'and' || clause.type === 'or') {
      clause.clauses.forEach((part) => addValues(field, part));
    } else if (clause.type === 'not') {
      addValues(field, clause.clause);
    } else {
      addPill(field, toPillValue(clause));
    }
  };

  switch (query.type) {
    case 'and':
    case 'or':
    case 'proximity':
    case 'near':
      query.clauses.forEach((clause) => collectLookups(clause, lookups));
      break;
    case 'not':
      collectLookups(query.clause, lookups);
      break;
    case 'not-in':
    case 'containing':
    case 'notcontaining':
      collectLookups(query.clause, lookups);
      collectLookups(query.container, lookups);
      break;
    case 'field':
      addValues(query.field, query.clause);
      break;
    case 'entity':
      addPill(query.field, toPillValue(query));
      break;
    default:
      break;
  }
  return lookups;
}

async function findConcepts(elastic: Client, search: ConceptSearch, value: PillValue): Promise<ResolvedConcepts> {
  const ids = value.kind === 'record' ? [toRecordId(value.id).localId] : await findConceptIds(elastic, value);
  // Only the concept ids in the text need the narrower concepts: the paths of a document include them
  const narrower = search.token && ids.length > 0
    ? await Promise.all((search.narrower ?? []).map((paths) => findNarrower(elastic, paths, ids)))
    : [];
  return { ids, withNarrower: [...new Set([...ids, ...narrower.flat()])] };
}

// The concepts with this label. A concept whose label is exactly the text goes before concepts that
// only have the text in a longer label: `koopman` is the merchant, not also every "koopman van …"
async function findConceptIds(elastic: Client, value: Extract<PillValue, { kind: 'text' }>): Promise<string[]> {
  const result = await elastic.search<{ title?: string[] }>({
    index: thesaurus,
    size: 100,
    _source: ['title'],
    query: toTitleQuery(value),
  });
  const concepts = result.hits.hits.map((hit) => ({
    id: toRecordId(hit._id!).localId,
    labels: (hit._source?.title ?? []).map(normalize),
  }));
  const exact = concepts.filter(({ labels }) => labels.includes(normalize(value.text)));
  return (exact.length > 0 && !value.pattern ? exact : concepts).slice(0, maxConcepts).map(({ id }) => id);
}

// The concepts below the given ones, read from the paths of concept ids that the index holds
async function findNarrower(elastic: Client, { index, field }: ConceptPaths, ids: string[]): Promise<string[]> {
  const result = await elastic.search({
    index,
    size: 0,
    aggs: { paths: { terms: { field, size: 10000, include: `.*(${ids.map(escapeRegex).join('|')}).*` } } },
  });
  const buckets = (result.aggregations?.paths as AggregationsStringTermsAggregate | undefined)?.buckets as AggregationsStringTermsBucket[] | undefined;
  return (buckets ?? []).flatMap((bucket) => {
    const path = (bucket.key as string).split(pathSeparator);
    const from = path.findIndex((id) => ids.includes(id));
    return from < 0 ? [] : path.slice(from + 1);
  });
}

// Every spelling of a picked record, or of the records with a name
async function findNames(elastic: Client, index: RecordIndex, value: PillValue): Promise<string[]> {
  const result = await elastic.search<{ title?: string[]; label?: string }>({
    index,
    size: maxRecords,
    _source: ['title', 'label'],
    query: value.kind === 'record'
      ? { ids: { values: [toRecordId(value.id).documentId] } }
      : toTitleQuery(value),
  });
  const names = result.hits.hits.flatMap((hit) => hit._source?.title ?? []);
  // A record that is not in the index is searched by the name it was picked or written with
  const fallback = value.kind === 'record' ? value.label : value.text;
  return names.length > 0 ? [...new Set(names)].slice(0, maxNames) : [fallback];
}

// The records or concepts with the text in a label, or with a label that fits the wildcard pattern
function toTitleQuery(value: Extract<PillValue, { kind: 'text' }>): QueryDslQueryContainer {
  return value.pattern
    ? { wildcard: { title: { value: value.pattern.toLowerCase() } } }
    : { match_phrase: { title: value.text } };
}

const normalize = (text: string) => text.trim().toLowerCase();

const escapeRegex = (text: string) => text.replace(/[.?+*|{}[\]()"\\#@&<>~]/g, '\\$&');

// What was looked up is kept for an hour: the indexes change, but not often
const cache = new Map<string, { answer: Promise<unknown>; at: number }>();
const maxCached = 2000;
const maxAge = 60 * 60 * 1000;
const maxKeyLength = 200;

function cached<T>(key: string, lookup: () => Promise<T>): Promise<T> {
  const kept = cache.get(key);
  if (kept && Date.now() - kept.at < maxAge) {
    return kept.answer as Promise<T>;
  }
  const answer = lookup();
  // A text that long is no label or name that is asked for twice
  if (key.length <= maxKeyLength) {
    if (cache.size >= maxCached) {
      cache.clear();
    }
    cache.set(key, { answer, at: Date.now() });
    // A failed lookup is tried again the next time
    void answer.catch(() => cache.delete(key));
  }
  return answer;
}
