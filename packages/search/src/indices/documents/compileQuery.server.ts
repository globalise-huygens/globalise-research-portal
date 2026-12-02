import type { AnyQuery, EntityQuery, FieldQuery, TreeQuery } from '@knaw-huc/searchfield';
import type { QueryDslIntervalsContainer, QueryDslQueryContainer } from '@elastic/elasticsearch/api/types';
import { eventTypes, findAnnotationType, findEventTypes } from '../../fields/annotationTypes';
import { type DocumentsSearch, type FieldDefinition, findField, toFieldName } from '../../fields/fieldRegistry';
import { overlapsYears } from '../../elasticsearch/yearRange';
import { canSearchAny, escapePattern, toLookupKey, toPillValue, toRecordId, type PillValue } from './pills';
import { nothingResolved, type ResolvedConcepts, type ResolvedQuery } from './resolvedQuery';

export type CompileOptions = {
  // What the pills refer to in the reference data (resolveQuery.server.ts)
  resolved?: ResolvedQuery;
  // The selected spelling variants per plain word or phrase of the query
  expansions?: Record<string, string[]>;
  // The fields of the query language; those of the field registry unless given
  findField?: (name: string) => FieldDefinition | undefined;
};

type Query = QueryDslQueryContainer;
type Interval = QueryDslIntervalsContainer;

// Where a part of the query is searched: the field, and whether its plain words get their variants
type Scope = {
  field: string;
  expand: boolean;
};

const annotatedText = 'annotatedText';
const noMatch: Query = { match_none: {} };
const noConcepts: ResolvedConcepts = { ids: [], withNarrower: [] };

/**
 * Turns a query tree into an Elasticsearch query on the documents index. How a field is searched
 * comes from the field registry.
 *
 * The text with its annotations is in `annotatedText`. An annotation is indexed as tokens at the
 * positions of its words (`type:Place`, `placeId:GLOB2_894`, `personId:<concept id>`), so "inside an
 * annotation", "near" and NOT IN are `intervals` queries on that one field.
 */
export default function compileQuery(query: TreeQuery, options: CompileOptions = {}): Query {
  return new Compiler(options).query(query, { field: annotatedText, expand: true });
}

class Compiler {
  private readonly resolved: ResolvedQuery;
  private readonly expansions: Map<string, string[]>;
  private readonly searchOf: (field: string) => DocumentsSearch | undefined;

  constructor({ resolved = nothingResolved, expansions = {}, findField: find = findField }: CompileOptions) {
    this.resolved = resolved;
    this.searchOf = (field) => find(field)?.search.documents;
    this.expansions = new Map(Object.entries(expansions).map(([term, variants]) => [term.toLowerCase(), variants]));
  }

  query(query: TreeQuery, scope: Scope): Query {
    const { field } = scope;
    switch (query.type) {
      case 'and': {
        const clauses = query.clauses.filter(hasWords);
        return clauses.length > 0 ? { bool: { must: clauses.map((clause) => this.query(clause, scope)) } } : noMatch;
      }
      case 'or':
        return oneOf(query.clauses.map((clause) => this.query(clause, scope)));
      case 'not':
        return { bool: { must_not: [this.query(query.clause, scope)] } };
      case 'term':
        return oneOf([
          { match: { [field]: { query: query.value, boost: query.boost } } },
          ...this.variants(query.value, scope).map((variant) => ({ match_phrase: { [field]: { query: variant } } })),
        ]);
      case 'phrase':
        return oneOf([
          { match_phrase: { [field]: { query: query.value, slop: query.proximity, boost: query.boost } } },
          ...this.variants(query.value, scope).map((variant) => ({ match_phrase: { [field]: { query: variant } } })),
        ]);
      case 'regex':
        return { regexp: { [field]: { value: query.value, boost: query.boost } } };
      case 'prefix-wildcard':
        return { prefix: { [field]: { value: lower(query.value), boost: query.boost } } };
      case 'wildcard':
        return { wildcard: { [field]: { value: lower(query.value), boost: query.boost } } };
      case 'fuzzy':
        return { fuzzy: { [field]: { value: lower(query.value), fuzziness: query.distance, boost: query.boost } } };
      case 'field':
        return boosted(this.fieldQuery(query, scope), query.boost);
      case 'entity':
        return boosted(this.pickedQuery(query), query.boost);
      case 'any':
        return boosted(this.anyQuery(query), query.boost);
      case 'year': {
        const search = this.searchOf(query.field);
        return search?.by === 'years' ? overlapsYears(search.start, search.end, query.from, query.to) : noMatch;
      }
      case 'proximity':
      case 'near':
        return { intervals: { [field]: { ...this.interval(query, scope), boost: query.boost } } };
      case 'not-in':
        return { intervals: { [annotatedText]: { ...this.interval(query, scope), boost: query.boost } } };
      case 'containing':
      case 'notcontaining':
        // The earlier `containing(title, missive)`: the first argument is a metadata field
        if (query.container.type === 'term') {
          const inField = this.metadataQuery(query.container.value, query.clause);
          return query.type === 'containing' ? inField : { bool: { must_not: [inField] } };
        }
        return { intervals: { [annotatedText]: { ...this.interval(query, scope), boost: query.boost } } };
      default: {
        const unhandled: never = query;
        throw new Error(`Unsupported query: ${JSON.stringify(unhandled)}`);
      }
    }
  }

  // A part of the query as positions in the text, to be near other parts or inside an annotation
  interval(query: TreeQuery, scope: Scope): Interval {
    switch (query.type) {
      case 'term':
        return anyOf([
          { match: { query: query.value } },
          ...this.variants(query.value, scope).map((variant) => phrase(variant)),
        ]);
      case 'phrase':
        return anyOf([
          phrase(query.value, query.proximity),
          ...this.variants(query.value, scope).map((variant) => phrase(variant)),
        ]);
      case 'prefix-wildcard':
        return { prefix: { prefix: lower(query.value) } };
      case 'wildcard':
        return { wildcard: { pattern: lower(query.value) } };
      case 'fuzzy':
        return { fuzzy: { term: lower(query.value), fuzziness: query.distance ?? 'AUTO' } };
      case 'regex':
        return { regexp: { pattern: query.value } };
      case 'or':
        return anyOf(query.clauses.map((clause) => this.interval(clause, scope)));
      case 'and': {
        const clauses = query.clauses.filter(hasWords);
        return clauses.length > 0
          ? { all_of: { intervals: clauses.map((clause) => this.interval(clause, scope)), ordered: false } }
          : nowhere;
      }
      case 'proximity':
      case 'near': {
        const clauses = query.clauses.filter(hasWords).map((clause) => this.interval(clause, scope));
        return clauses.length > 1
          ? { all_of: { intervals: clauses, max_gaps: query.distance, ordered: false } }
          : anyOf(clauses);
      }
      case 'field':
        return this.fieldInterval(query);
      case 'entity':
        return this.pickedInterval(query);
      case 'any':
        return this.anyInterval(query);
      // Variants of a word are not searched on either side of NOT IN
      case 'not-in':
        return outside(this.interval(query.clause, noVariants), this.interval(query.container, noVariants));
      case 'containing':
      case 'notcontaining': {
        if (query.container.type === 'term') {
          throw new Error(`Metadata field '${query.container.value}' is not supported inside near()`);
        }
        const container = this.interval(query.container, noVariants);
        const clause = this.interval(query.clause, noVariants);
        return query.type === 'containing' ? inside(clause, container) : outside(clause, container);
      }
      case 'not':
      case 'year':
        throw new Error(`'${query.type}' is not supported inside ( … )~N`);
      default: {
        const unhandled: never = query;
        throw new Error(`Unsupported query: ${JSON.stringify(unhandled)}`);
      }
    }
  }

  private fieldQuery(query: FieldQuery, scope: Scope): Query {
    const search = this.searchOf(query.field);
    // A pill inside `translation:( … )` is reported by the parser: the translation has no annotations
    if (!search || scope.field !== annotatedText) {
      return noMatch;
    }

    const { clause } = query;
    switch (search.by) {
      case 'annotation':
      case 'names':
      case 'annotationType':
      case 'token':
        return { intervals: { [annotatedText]: this.fieldInterval(query) } };
      case 'concept':
        return distribute(clause, (value) => this.conceptQuery(query.field, search, value));
      case 'event':
        return distribute(clause, (value) => oneOf(eventTypesOf(value).map(typeTerm)));
      case 'text':
      case 'keyword':
        return this.metadataQuery(query.field, clause);
      case 'translation':
        return search.available ? this.query(clause, { field: search.field, expand: false }) : noMatch;
      // `year:` is a query node of its own
      case 'years':
        return noMatch;
    }
  }

  // The value in a metadata field of the registry: a text or a keyword field of the index
  private metadataQuery(field: string, clause: TreeQuery): Query {
    const search = this.searchOf(toFieldName(field) ?? field);
    switch (search?.by) {
      case 'text':
        return this.query(clause, { field: search.field, expand: false });
      case 'keyword':
        return distribute(clause, (value) => keywordQuery(search.field, search.match, value));
      default:
        return noMatch;
    }
  }

  private fieldInterval({ field, clause }: FieldQuery): Interval {
    const search = this.searchOf(field);
    switch (search?.by) {
      case 'annotation':
        return clause.type === 'entity'
          ? this.recordInterval(field, search, clause)
          : inside(this.interval(clause, noVariants), typeToken(search.annotationType));
      case 'names':
        return this.namesInterval(field, search.annotationType, clause);
      case 'concept':
        return anyOf(this.conceptTokens(field, search, clause).map(token));
      case 'event':
        return anyOf(leaves(clause).flatMap(eventTypesOf).map(typeToken));
      case 'annotationType':
        return anyOf(leaves(clause).flatMap((value) => findAnnotationType(textOf(value)) ?? []).map(typeToken));
      case 'token':
        return anyOf(leaves(clause).map((value) => (value.kind === 'text' && value.pattern
          ? { wildcard: { pattern: `${search.key}:${value.pattern}`, analyzer: 'keyword' } }
          : token(`${search.key}:${textOf(value)}`))));
      // The page says that translations can't be searched yet (queryMessages.ts)
      case 'translation':
        return nowhere;
      default:
        throw new Error(`'${field}:' is not in the text, so it is not supported inside ( … )~N or after NOT IN`);
    }
  }

  // A picked suggestion: a specific record or concept
  private pickedQuery(query: EntityQuery): Query {
    const search = query.field ? this.searchOf(query.field) : undefined;
    if (!query.field || !search) {
      // No field searches this type of record: its label as words, as before
      return { match_phrase: { [annotatedText]: { query: query.label } } };
    }
    if (search.by === 'concept') {
      return this.conceptQuery(query.field, search, toPillValue(query)!);
    }
    return { intervals: { [annotatedText]: this.pickedInterval(query) } };
  }

  private pickedInterval(query: EntityQuery): Interval {
    const search = query.field ? this.searchOf(query.field) : undefined;
    switch (search?.by) {
      case 'annotation':
        return this.recordInterval(query.field!, search, query);
      case 'names':
        return this.namesInterval(query.field!, search.annotationType, query);
      case 'concept':
        return anyOf(this.conceptTokens(query.field!, search, query).map(token));
      default:
        return phrase(query.label);
    }
  }

  // A record by its id in the text, or else by every spelling of its record inside an annotation of its type
  private recordInterval(field: string, search: Extract<DocumentsSearch, { by: 'annotation' }>, record: EntityQuery): Interval {
    return search.idToken
      ? token(`${search.idToken}:${toRecordId(record.id).localId}`)
      : this.namesInterval(field, search.annotationType, record);
  }

  private namesInterval(field: string, annotationType: string, clause: TreeQuery): Interval {
    const names = leaves(clause).flatMap((value) => this.resolved.names[toLookupKey(field, value)] ?? [labelOf(value)]);
    return inside(anyOf(names.map((name) => phrase(name))), typeToken(annotationType));
  }

  // Documents with the concept or a narrower one: by the paths of concept ids of the document, and
  // by the concept ids in the text, which also mark where it is mentioned
  private conceptQuery(field: string, search: Extract<DocumentsSearch, { by: 'concept' }>, value: PillValue): Query {
    const { ids, withNarrower } = this.resolved.concepts[toLookupKey(field, value)] ?? noConcepts;
    const inPaths = (search.paths ?? []).flatMap((path) => ids.map((id) => ({ match_phrase: { [path]: id } })));
    const inText = search.token && withNarrower.length > 0
      ? [{ terms: { [annotatedText]: withNarrower.map((id) => `${search.token}:${id}`) } }]
      : [];
    return oneOf([...inPaths, ...inText]);
  }

  private conceptTokens(field: string, search: Extract<DocumentsSearch, { by: 'concept' }>, clause: TreeQuery): string[] {
    if (!search.token) {
      throw new Error(`'${field}:' is not in the text, so it is not supported inside ( … )~N or after NOT IN`);
    }
    return leaves(clause)
      .flatMap((value) => this.resolved.concepts[toLookupKey(field, value)]?.withNarrower ?? [])
      .map((id) => `${search.token}:${id}`);
  }

  // `ship:*`: any annotation of the kind of the field, or any document with a value in the field
  private anyQuery(query: AnyQuery): Query {
    const search = this.searchOf(query.field);
    if (!search || !canSearchAny(search)) {
      return noMatch;
    }
    switch (search.by) {
      case 'text':
        return { exists: { field: search.field } };
      case 'keyword':
        // An empty value is no value
        return { bool: { must: [{ exists: { field: search.field } }], must_not: [{ term: { [search.field]: '' } }] } };
      case 'years':
        return { exists: { field: search.start } };
      case 'translation':
        return search.available ? { exists: { field: search.field } } : noMatch;
      case 'concept':
        return search.anyAnnotationType
          ? typeTerm(search.anyAnnotationType)
          : oneOf((search.paths ?? []).map((path) => ({ exists: { field: path } })));
      default:
        return oneOf(this.anyTypes(search).map(typeTerm));
    }
  }

  private anyInterval(query: AnyQuery): Interval {
    const search = this.searchOf(query.field);
    // The page says which "any" can't be searched, and that translations can't yet (queryMessages.ts)
    if (!search || !canSearchAny(search) || search.by === 'translation') {
      return nowhere;
    }
    const types = this.anyTypes(search);
    if (types.length === 0) {
      throw new Error(`'${query.field}:*' is not in the text, so it is not supported inside ( … )~N or after NOT IN`);
    }
    return anyOf(types.map(typeToken));
  }

  // The annotation types that "any …" of a field stands for
  private anyTypes(search: DocumentsSearch): string[] {
    switch (search.by) {
      case 'annotation':
        return [search.annotationType];
      case 'concept':
        return search.anyAnnotationType ? [search.anyAnnotationType] : [];
      case 'event':
        return eventTypes.map(({ type }) => type);
      default:
        return [];
    }
  }

  private variants(value: string, scope: Scope): string[] {
    return scope.expand ? this.expansions.get(value.toLowerCase()) ?? [] : [];
  }
}

const noVariants: Scope = { field: annotatedText, expand: false };

// A field over the parts of its value: `settlement:(Ternate OR Ambon)` is either settlement
function distribute(clause: TreeQuery, toQuery: (value: PillValue) => Query): Query {
  switch (clause.type) {
    case 'and':
      return { bool: { must: clause.clauses.map((part) => distribute(part, toQuery)) } };
    case 'or':
      return oneOf(clause.clauses.map((part) => distribute(part, toQuery)));
    case 'not':
      return { bool: { must_not: [distribute(clause.clause, toQuery)] } };
    default: {
      const value = toPillValue(clause);
      return value ? toQuery(value) : noMatch;
    }
  }
}

// The values in the value of a field, where each of them is enough: `event:(Payment OR Purchase)`
function leaves(clause: TreeQuery): PillValue[] {
  if (clause.type === 'or' || clause.type === 'and') {
    return clause.clauses.flatMap(leaves);
  }
  const value = toPillValue(clause);
  return value ? [value] : [];
}

const textOf = (value: PillValue) => (value.kind === 'record' ? toRecordId(value.id).localId : value.text);
const labelOf = (value: PillValue) => (value.kind === 'record' ? value.label : value.text);

function eventTypesOf(value: PillValue): string[] {
  return findEventTypes(labelOf(value)) ?? [];
}

function keywordQuery(field: string, match: 'exact' | 'contains', value: PillValue): Query {
  if (value.kind === 'text' && value.pattern) {
    return { wildcard: { [field]: { value: value.pattern, case_insensitive: true } } };
  }
  const text = labelOf(value);
  return match === 'contains'
    ? { wildcard: { [field]: { value: `*${escapePattern(text)}*`, case_insensitive: true } } }
    : { term: { [field]: { value: text, case_insensitive: true } } };
}

// The index holds its words in small letters, and a word with a wildcard or a `~` is not analysed
const lower = (value: string) => value.toLowerCase();

// A term of only punctuation (`peper - nagelen`) is no word in the index, so it would match nothing
function hasWords(query: TreeQuery): boolean {
  return query.type !== 'term' || /[\p{L}\p{N}]/u.test(query.value);
}

// A boost on a pill, whatever the pill is compiled to
function boosted(query: Query, boost: number | undefined): Query {
  return boost === undefined ? query : { bool: { must: [query], boost } };
}

function oneOf(queries: Query[]): Query {
  if (queries.length === 0) {
    return noMatch;
  }
  return queries.length === 1 ? queries[0] : { bool: { should: queries, minimum_should_match: 1 } };
}

const typeTerm = (annotationType: string): Query => ({ term: { [annotatedText]: { value: `type:${annotationType}` } } });

// An annotation token, which is one exact token in the text
const token = (value: string): Interval => ({ match: { query: value, analyzer: 'keyword' } });
const typeToken = (annotationType: string): Interval => token(`type:${annotationType}`);

// A token that no text has
const nowhere = token('type:');

function anyOf(intervals: Interval[]): Interval {
  if (intervals.length === 0) {
    return nowhere;
  }
  return intervals.length === 1 ? intervals[0] : { any_of: { intervals } };
}

// Intervals have no phrase of their own: every word, in order, with nothing in between.
// With a proximity the words may be that far apart, in any order
function phrase(value: string, proximity?: number): Interval {
  return { match: { query: value, max_gaps: proximity ?? 0, ordered: proximity === undefined } };
}

const inside = (clause: Interval, container: Interval): Interval =>
  ({ all_of: { intervals: [clause], filter: { overlapping: container } } });

const outside = (clause: Interval, container: Interval): Interval =>
  ({ all_of: { intervals: [clause], filter: { not_overlapping: container } } });
