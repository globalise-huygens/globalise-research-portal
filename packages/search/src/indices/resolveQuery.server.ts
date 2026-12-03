import type { TreeQuery } from '@knaw-huc/searchfield';
import type { Client } from '@elastic/elasticsearch';
import type {
  AggregationsStringTermsAggregate, AggregationsStringTermsBucket, QueryDslQueryContainer,
} from '@elastic/elasticsearch/lib/api/types';
import { escapeRegex } from '../elasticsearch/escapeRegex';
import { findHeldConcepts, toHeldValues } from '../elasticsearch/heldConcepts';
import { toRuntimeMappings } from '../elasticsearch/storedFields';
import { createTimedCache, oneHour } from '../elasticsearch/timedCache';
import {
  type ConceptPaths, type DocumentsSearch, findField, findSearch, type RecordIndex, type RecordsSearch,
} from '../fields/fieldRegistry';
import { pathSeparator, tabFacets } from '../fields/facets';
import { getConceptHierarchy } from '../hierarchy/conceptHierarchy.server';
import { defaultTab, isRecordsTab, type RecordsTab, tabDefinitions, type Tab } from '../fields/tabs';
import { toLookupKey, toPillValue, toRecordId, type PillValue } from './pills';
import type { RecordReference, ResolvedConcepts, ResolvedQuery } from './resolvedQuery';

// Enough to find every concept or record that a user means, and few enough for one query
const maxConcepts = 20;
const maxRecords = 20;
const maxNames = 200;
// More pills than anyone writes; a request with more is not a search
const maxLookups = 50;

const thesaurus = 'thesaurus-objects';

/**
 * Looks up what the pills of a query refer to in the reference data, for the search of a tab: the
 * concepts with a label, with their narrower concepts, and the spellings of records. The indexes
 * hold concept ids and names, not the labels that a user writes.
 */
export default async function resolveQuery(elastic: Client, query: TreeQuery, tab: Tab = defaultTab): Promise<ResolvedQuery> {
  const lookups = collectLookups(query, tab);
  if (lookups.concepts.length + lookups.names.length + lookups.records.length > maxLookups) {
    throw new Error(`A query can have at most ${maxLookups} pills that are looked up`);
  }
  const [concepts, names, records] = await Promise.all([
    Promise.all(lookups.concepts.map(async ({ key, narrower, fields, value }) => [
      key,
      await cached(`concept|${tab}|${key}`, () => findConcepts(elastic, narrower, value, isRecordsTab(tab) ? { tab, fields } : undefined)),
    ] as const)),
    Promise.all(lookups.names.map(async ({ key, records, value }) =>
      [key, await cached(`names|${key}`, () => findNames(elastic, records, value))] as const)),
    Promise.all(lookups.records.map(async ({ key, records, value }) =>
      [key, await cached(`records|${records}|${key}`, () => findReferences(elastic, records, value))] as const)),
  ]);
  return { concepts: Object.fromEntries(concepts), names: Object.fromEntries(names), records: Object.fromEntries(records) };
}

type Lookups = {
  // `narrower`: where the concepts below a concept are read. `fields`: the fields of the records
  // of the tab that hold the concept
  concepts: { key: string; narrower: readonly ConceptPaths[]; fields?: readonly string[]; value: PillValue }[];
  names: { key: string; records: RecordIndex; value: PillValue }[];
  // The records themselves, for the records that name them
  records: { key: string; records: RecordIndex; value: PillValue }[];
};

// What a tab needs to know of a pill before it can search it
type Lookup =
  | { narrower: readonly ConceptPaths[]; fields?: readonly string[] }
  | { records: RecordIndex; as: 'names' | 'records' }
  | undefined;

function toLookup(field: string, value: PillValue, tab: Tab): Lookup {
  return isRecordsTab(tab)
    ? toRecordsLookup(findSearch(field, tab))
    : toDocumentsLookup(findField(field)?.search.documents, value);
}

function toDocumentsLookup(search: DocumentsSearch | undefined, value: PillValue): Lookup {
  switch (search?.by) {
    case 'concept':
      // Only the concept ids in the text need the narrower concepts: the paths of a document include them
      return { narrower: search.token ? search.narrower ?? [] : [] };
    case 'names':
      return { records: search.records, as: 'names' };
    case 'annotation':
      return search.records && !search.idToken && value.kind === 'record' ? { records: search.records, as: 'names' } : undefined;
    default:
      return undefined;
  }
}

function toRecordsLookup(search: RecordsSearch | undefined): Lookup {
  switch (search?.by) {
    case 'concept':
      return { narrower: search.narrower, fields: search.fields };
    case 'conceptRecord':
      return { narrower: search.narrower };
    case 'names':
      return { records: search.records, as: 'names' };
    case 'link':
      return { records: search.records, as: 'records' };
    default:
      return undefined;
  }
}

function collectLookups(query: TreeQuery, tab: Tab, lookups: Lookups = { concepts: [], names: [], records: [] }): Lookups {
  const addPill = (field: string | undefined, value: PillValue | undefined) => {
    const lookup = field && value ? toLookup(field, value, tab) : undefined;
    if (!field || !value || !lookup) {
      return;
    }
    const key = toLookupKey(field, value);
    if ('narrower' in lookup) {
      lookups.concepts.push({ key, narrower: lookup.narrower, fields: lookup.fields, value });
    } else {
      lookups[lookup.as].push({ key, records: lookup.records, value });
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
      query.clauses.forEach((clause) => collectLookups(clause, tab, lookups));
      break;
    case 'not':
      collectLookups(query.clause, tab, lookups);
      break;
    case 'not-in':
    case 'containing':
    case 'notcontaining':
      collectLookups(query.clause, tab, lookups);
      collectLookups(query.container, tab, lookups);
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

/**
 * The concepts of a pill, with the concepts below them. Those are read from the paths that the
 * indexes hold (`narrowerIn`), and for a tab with records (`records`) also from the hierarchy of
 * the thesaurus, which knows every concept. The documents are searched by the paths of the index
 * only: their text holds a token per concept, and a broad concept has thousands of concepts below it.
 *
 * For the fields of the records that hold the concept, the answer also has what each of them holds
 * of these concepts: that is what the tab is searched by.
 */
async function findConcepts(
  elastic: Client,
  narrowerIn: readonly ConceptPaths[],
  value: PillValue,
  records?: { tab: RecordsTab; fields?: readonly string[] },
): Promise<ResolvedConcepts> {
  const ids = value.kind === 'record'
    ? [toRecordId(value.id).localId]
    : await cached(`conceptIds|${toLookupKey('', value)}`, () => findConceptIds(elastic, value));
  const narrower = ids.length > 0
    ? await Promise.all(narrowerIn.map((paths) => findNarrower(elastic, paths, ids)))
    : [];
  const hierarchy = records && ids.length > 0 ? await getConceptHierarchy() : undefined;
  const below = hierarchy ? ids.flatMap((id) => [...hierarchy.withNarrower(id)]) : [];
  const withNarrower = [...new Set([...ids, ...narrower.flat(), ...below])];
  if (!records?.fields || withNarrower.length === 0) {
    return { ids, withNarrower };
  }
  const index = { esIndex: tabDefinitions[records.tab].index, runtimeMappings: toRuntimeMappings(tabFacets[records.tab]) };
  const held = await Promise.all(records.fields.map(async (field) =>
    [field, toHeldValues(await findHeldConcepts(elastic, index, field), withNarrower)] as const));
  return { ids, withNarrower, held: Object.fromEntries(held) };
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

// How other records name the picked record, or the records with a name
async function findReferences(elastic: Client, index: RecordIndex, value: PillValue): Promise<RecordReference[]> {
  const result = await elastic.search<{ identifier?: string[] }>({
    index,
    size: maxRecords,
    _source: ['identifier'],
    query: value.kind === 'record'
      ? { ids: { values: [toRecordId(value.id).documentId] } }
      : toTitleQuery(value),
  });
  const references = result.hits.hits.map((hit): RecordReference => {
    const { localId } = toRecordId(hit._id!);
    return { localId, identifiers: (hit._source?.identifier ?? []).filter((identifier) => identifier !== localId) };
  });
  // A picked record that is not in the index is still named by its id
  return references.length === 0 && value.kind === 'record'
    ? [{ localId: toRecordId(value.id).localId, identifiers: [] }]
    : references;
}

// The records or concepts with the text in a label, or with a label that fits the wildcard pattern
function toTitleQuery(value: Extract<PillValue, { kind: 'text' }>): QueryDslQueryContainer {
  return value.pattern
    ? { wildcard: { title: { value: value.pattern.toLowerCase() } } }
    : { match_phrase: { title: value.text } };
}

const normalize = (text: string) => text.trim().toLowerCase();

// What was looked up is kept for an hour: the indexes change, but not often
const cached = createTimedCache({ maxAge: oneHour, maxEntries: 2000, maxKeyLength: 200 });
