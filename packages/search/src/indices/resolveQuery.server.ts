import type { TreeQuery } from '@knaw-huc/searchfield';
import type { Client } from '@elastic/elasticsearch';
import type {
  AggregationsStringTermsAggregate, AggregationsStringTermsBucket, QueryDslQueryContainer,
} from '@elastic/elasticsearch/lib/api/types';
import { findSchemeLabels } from '../elasticsearch/describeValues';
import { escapeRegex } from '../elasticsearch/escapeRegex';
import { hasText, isFilterText } from '../elasticsearch/facetItems';
import { createTimedCache, oneHour } from '../elasticsearch/timedCache';
import {
  type ConceptPaths, type DocumentsSearch, findField, findSearch, type RecordIndex, type RecordsSearch,
} from '../fields/fieldRegistry';
import { defaultTab, isRecordsTab, tabDefinitions, type Tab } from '../fields/tabs';
import { toLevels, toThesaurusId } from '../hierarchy/paths';
import { isOwnRecord, toLookupKey, toPillValue, toRecordId, type PillValue } from './pills';
import type { RecordReference, ResolvedConcepts, ResolvedQuery } from './resolvedQuery';

// Enough to find every concept or record that a user means, and few enough for one query
const maxConcepts = 20;
const maxRecords = 20;
const maxNames = 200;
// More pills than anyone writes; a request with more is not a search
const maxLookups = 50;
// The thesaurus has some twenty schemes and collections
const maxLabelledValues = 100;

const thesaurus = 'thesaurus-objects';

/**
 * Looks up what the pills of a query refer to in the reference data, for the search of a tab: the
 * concepts with a label, the spellings of records, the schemes with a label, and for the
 * documents the concepts below a concept. The indexes hold concept ids and names, not the labels
 * that a user writes.
 */
export default async function resolveQuery(elastic: Client, query: TreeQuery, tab: Tab = defaultTab): Promise<ResolvedQuery> {
  const lookups = collectLookups(query, tab);
  if (lookups.concepts.length + lookups.names.length + lookups.records.length + lookups.values.length > maxLookups) {
    throw new Error(`A query can have at most ${maxLookups} pills that are looked up`);
  }
  const [concepts, names, records, values] = await Promise.all([
    Promise.all(lookups.concepts.map(async ({ key, narrower, value }) =>
      [key, await cached(`concept|${tab}|${key}`, () => findConcepts(elastic, narrower, value))] as const)),
    Promise.all(lookups.names.map(async ({ key, records, value }) =>
      [key, await cached(`names|${key}`, () => findNames(elastic, records, value))] as const)),
    Promise.all(lookups.records.map(async ({ key, records, value }) =>
      [key, await cached(`records|${records}|${key}`, () => findReferences(elastic, records, value))] as const)),
    Promise.all(lookups.values.map(async ({ key, index, field, text }) =>
      [key, await cached(`values|${index}|${key}`, () => findLabelledValues(elastic, index, field, text))] as const)),
  ]);
  return {
    concepts: Object.fromEntries(concepts),
    names: Object.fromEntries(names),
    records: Object.fromEntries(records),
    values: Object.fromEntries(values),
  };
}

type Lookups = {
  // `narrower`: where the concepts below a concept are read
  concepts: { key: string; narrower: readonly ConceptPaths[]; value: PillValue }[];
  names: { key: string; records: RecordIndex; value: PillValue }[];
  // The records themselves, for the records that name them
  records: { key: string; records: RecordIndex; value: PillValue }[];
  // The values of a field of the tab with the text in their label
  values: { key: string; index: string; field: string; text: string }[];
};

// What a tab needs to know of a pill before it can search it
type Lookup =
  | { narrower: readonly ConceptPaths[] }
  | { records: RecordIndex; as: 'names' | 'records' }
  | { labelled: string; text: string }
  | undefined;

function toLookup(field: string, value: PillValue, tab: Tab): Lookup {
  return isRecordsTab(tab)
    ? toRecordsLookup(findSearch(field, tab), value)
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

function toRecordsLookup(search: RecordsSearch | undefined, value: PillValue): Lookup {
  switch (search?.by) {
    // A picked scheme is its id. A typed one is looked up by its label, without its wildcards:
    // a label is searched for the words, as the filters are
    case 'value':
      return search.labelled && value.kind === 'text'
        ? { labelled: search.field, text: value.text.replace(/[*?]/g, ' ') }
        : undefined;
    // The ways of a record have every concept above its own: only the concepts themselves are looked up
    case 'concept':
    case 'conceptRecord':
      return { narrower: [] };
    case 'names':
      return { records: search.records, as: 'names' };
    case 'link':
      return { records: search.records, as: 'records' };
    // A record of the tab itself, with the records that are within it
    case 'record':
      return search.within && { records: search.within.records, as: 'records' };
    default:
      return undefined;
  }
}

function collectLookups(query: TreeQuery, tab: Tab, lookups: Lookups = { concepts: [], names: [], records: [], values: [] }): Lookups {
  const addPill = (field: string | undefined, value: PillValue | undefined) => {
    const lookup = field && value ? toLookup(field, value, tab) : undefined;
    if (!field || !value || !lookup) {
      return;
    }
    const key = toLookupKey(field, value);
    if ('narrower' in lookup) {
      lookups.concepts.push({ key, narrower: lookup.narrower, value });
    } else if ('labelled' in lookup) {
      lookups.values.push({ key, index: tabDefinitions[tab].index, field: lookup.labelled, text: lookup.text });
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
 * The concepts of a pill, with the concepts below them, read from the ways that the indexes hold
 * (`narrowerIn`). Only the text of the documents needs those: it holds a token per concept. The
 * ways of a document or record have every concept above its own, so they are searched by the
 * concept alone.
 */
async function findConcepts(elastic: Client, narrowerIn: readonly ConceptPaths[], value: PillValue): Promise<ResolvedConcepts> {
  const ids = value.kind === 'record'
    ? [toRecordId(value.id).localId]
    : await cached(`conceptIds|${toLookupKey('', value)}`, () => findConceptIds(elastic, value));
  const narrower = ids.length > 0
    ? await Promise.all(narrowerIn.map((paths) => findNarrower(elastic, paths, ids)))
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

// The concepts below the given ones, read from the ways to concepts that the index holds. A way
// names a concept by its id, with or without `thesaurus:` before it
async function findNarrower(elastic: Client, { index, field }: ConceptPaths, ids: string[]): Promise<string[]> {
  const result = await elastic.search({
    index,
    size: 0,
    aggs: { paths: { terms: { field, size: 10000, include: `.*(${ids.map(escapeRegex).join('|')}).*` } } },
  });
  const buckets = (result.aggregations?.paths as AggregationsStringTermsAggregate | undefined)?.buckets as AggregationsStringTermsBucket[] | undefined;
  return (buckets ?? []).flatMap((bucket) => {
    const path = toLevels(bucket.key as string).map(toThesaurusId);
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
  // A place that the gazetteer does not have is no record: it is named by its address elsewhere
  if (value.kind === 'record' && !isOwnRecord(value.id)) {
    return [{ id: value.id, localId: value.id, identifiers: [] }];
  }
  const result = await elastic.search<{ identifier?: string[] }>({
    index,
    size: maxRecords,
    _source: ['identifier'],
    query: value.kind === 'record'
      ? { ids: { values: [toRecordId(value.id).documentId] } }
      : toTitleQuery(value),
  });
  const references = result.hits.hits.map((hit): RecordReference => {
    const { documentId, localId } = toRecordId(hit._id!);
    return { id: documentId, localId, identifiers: (hit._source?.identifier ?? []).filter((identifier) => identifier !== localId) };
  });
  // A picked record that is not in the index is still named by its id
  if (references.length === 0 && value.kind === 'record') {
    const { documentId, localId } = toRecordId(value.id);
    return [{ id: documentId, localId, identifiers: [] }];
  }
  return references;
}

// The values of a field whose label has the text. The field holds the ids of records of the
// thesaurus that are no concepts, a scheme or a collection: their labels are read from the thesaurus
async function findLabelledValues(elastic: Client, index: string, field: string, text: string): Promise<string[]> {
  // A text without a word (only wildcards) is no label to look for
  if (!isFilterText(text)) {
    return [];
  }
  const result = await elastic.search({ index, size: 0, aggs: { values: { terms: { field, size: maxLabelledValues } } } });
  const buckets = (result.aggregations?.values as AggregationsStringTermsAggregate | undefined)?.buckets as AggregationsStringTermsBucket[] | undefined;
  const values = (buckets ?? []).map((bucket) => bucket.key as string);
  const labels = values.length > 0 ? await findSchemeLabels(values) : new Map<string, string>();
  return values.filter((value) => hasText(labels.get(value) ?? '', text));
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
