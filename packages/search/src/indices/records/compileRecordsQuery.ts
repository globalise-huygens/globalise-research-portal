import type { AnyQuery, EntityQuery, FieldQuery, TreeQuery } from '@knaw-huc/searchfield';
import type { QueryDslQueryContainer } from '@elastic/elasticsearch/lib/api/types';
import { escapeRegex } from '../../elasticsearch/escapeRegex';
import { overlapsYears } from '../../elasticsearch/yearRange';
import { findSearch, type RecordsSearch } from '../../fields/fieldRegistry';
import { tabDefinitions, type RecordsTab } from '../../fields/tabs';
import { namesRecordQuery } from '../../hierarchy/pathQueries';
import { toTextField } from '../../hierarchy/paths';
import { toLookupKey, toPillValue, toRecordId, type PillValue } from '../pills';
import { boosted, distribute, hasWords, lower, noMatch, oneOf, patternQuery } from '../queryParts';
import { nothingResolved, type RecordReference, type ResolvedQuery } from '../resolvedQuery';
import whyNotSearched from '../whyNotSearched';

export type CompileRecordsOptions = {
  tab: RecordsTab;
  // What the pills refer to in the reference data (resolveQuery.server.ts)
  resolved?: ResolvedQuery;
  // The selected spelling variants per plain word of the query
  expansions?: Record<string, string[]>;
};

type Query = QueryDslQueryContainer;

// Every name and spelling of a record, as text
const names = 'title';

// What puts the record that was picked before the records within it
const firstBoost = 100;

/**
 * Turns a query tree into an Elasticsearch query on the records of a tab: persons, places, ships
 * and the other object types. Plain words are searched in the names of the records; how a field is
 * searched comes from the field registry. Null when the tab can't search the query
 * (indices/whyNotSearched.ts).
 */
export default function compileRecordsQuery(query: TreeQuery, options: CompileRecordsOptions): Query | null {
  return whyNotSearched(query, options.tab) ? null : new RecordsCompiler(options).query(query);
}

class RecordsCompiler {
  private readonly tab: RecordsTab;
  private readonly resolved: ResolvedQuery;
  private readonly expansions: Map<string, string[]>;

  constructor({ tab, resolved = nothingResolved, expansions = {} }: CompileRecordsOptions) {
    this.tab = tab;
    this.resolved = resolved;
    this.expansions = new Map(Object.entries(expansions).map(([term, variants]) => [lower(term), variants]));
  }

  query(query: TreeQuery): Query {
    switch (query.type) {
      case 'field':
        return boosted(this.fieldQuery(query), query.boost);
      case 'entity':
        return boosted(this.pickedQuery(query), query.boost);
      case 'any':
        return boosted(this.anyQuery(query), query.boost);
      case 'year': {
        const search = findSearch(query.field, this.tab);
        // A record can have only a first or only a last date; its row shows that year, so `year:` finds it
        return search?.by === 'years'
          ? overlapsYears(search.start, search.end, query.from, query.to, { orOneDate: true })
          : noMatch;
      }
      default:
        return this.inNames(query, true);
    }
  }

  // Words in the names of the records. `expand`: plain words also by their selected variants
  private inNames(query: TreeQuery, expand: boolean): Query {
    switch (query.type) {
      case 'and': {
        const clauses = query.clauses.filter(hasWords);
        return clauses.length > 0
          ? boosted({ bool: { must: clauses.map((clause) => this.part(clause, expand)) } }, query.boost)
          : noMatch;
      }
      case 'or':
        return boosted(oneOf(query.clauses.map((clause) => this.part(clause, expand))), query.boost);
      case 'not':
        return { bool: { must_not: [this.part(query.clause, expand)] } };
      // As a phrase: the parts of a word with a hyphen next to each other (compileQuery.server.ts)
      case 'term':
        return oneOf([
          { match_phrase: { [names]: { query: query.value, boost: query.boost } } },
          ...this.otherNames(query.value),
          ...this.variants(query.value, expand).map((variant) => ({ match_phrase: { [names]: { query: variant } } })),
        ]);
      // As written, without spelling variants
      case 'phrase':
        return oneOf([
          { match_phrase: { [names]: { query: query.value, slop: query.proximity, boost: query.boost } } },
          ...this.otherNames(query.value),
        ]);
      case 'regex':
      case 'prefix-wildcard':
      case 'wildcard':
      case 'fuzzy':
        return patternQuery(names, query);
      case 'entity':
        return { match_phrase: { [names]: { query: query.label } } };
      // What a tab with records can't search never gets here (whyNotSearched.ts)
      default:
        return noMatch;
    }
  }

  // A part of the query at the top is a field or a pill; inside `person:( … )` it is words
  private part(query: TreeQuery, expand: boolean): Query {
    return expand ? this.query(query) : this.inNames(query, false);
  }

  // The names that a record is also found by, which the index holds in a field of their own: the
  // rulers of a polity. As a phrase, so by whole words of such a name: `jan` is not in "Panjang"
  private otherNames(value: string): Query[] {
    const { alsoNamed } = tabDefinitions[this.tab];
    return alsoNamed ? [{ match_phrase: { [alsoNamed]: { query: value } } }] : [];
  }

  private fieldQuery({ field, clause }: FieldQuery): Query {
    const search = findSearch(field, this.tab);
    switch (search?.by) {
      case 'record':
        return clause.type === 'entity' ? this.recordQuery(field, search, clause) : this.inNames(clause, false);
      case 'name':
        return this.inNames(clause, false);
      case 'names':
      case 'link':
      case 'concept':
      case 'conceptRecord':
      case 'value':
        return distribute(clause, (value) => this.valueQuery(field, search, value));
      // `year:` is a query node of its own
      default:
        return noMatch;
    }
  }

  // A picked suggestion: a specific record or concept
  private pickedQuery(query: EntityQuery): Query {
    const search = query.field ? findSearch(query.field, this.tab) : undefined;
    switch (search?.by) {
      case 'record':
        return this.recordQuery(query.field!, search, query);
      case 'names':
      case 'link':
      case 'concept':
      case 'conceptRecord':
      case 'value':
        return this.valueQuery(query.field!, search, toPillValue(query)!);
      default:
        return this.inNames(query, false);
    }
  }

  // A record of this tab, by its id. And for a tab whose records are within each other (the
  // places) the records within it, by the ways to them: after the record itself, which is first
  private recordQuery(field: string, search: Extract<RecordsSearch, { by: 'record' }>, record: EntityQuery): Query {
    const ids = { values: [toRecordId(record.id).documentId] };
    if (!search.within) {
      return { ids };
    }
    const references = this.resolved.records[toLookupKey(field, toPillValue(record)!)] ?? [];
    const { paths } = search.within;
    return oneOf([
      { ids: { ...ids, boost: firstBoost } },
      ...references.flatMap((reference) => paths.flatMap((path) => toWayQueries(path, reference))),
    ]);
  }

  private valueQuery(
    field: string,
    search: Extract<RecordsSearch, { by: 'names' | 'link' | 'concept' | 'conceptRecord' | 'value' }>,
    value: PillValue,
  ): Query {
    const key = toLookupKey(field, value);
    switch (search.by) {
      case 'names': {
        const known = this.resolved.names[key] ?? [value.kind === 'record' ? value.label : value.text];
        const { field: wholeNames } = search;
        return oneOf(known.map((name): Query => (wholeNames
          ? { term: { [wholeNames]: { value: name, case_insensitive: true } } }
          : { match_phrase: { [names]: { query: name } } })));
      }
      case 'link':
        return oneOf((this.resolved.records[key] ?? []).flatMap((record) => [
          ...(search.fields ?? []).flatMap((linked) => toReferenceQueries(linked, record)),
          ...(search.paths ?? []).flatMap((path) => toWayQueries(path, record)),
        ]));
      // The ways of a record have every concept above its own: the concept is found with those below it
      case 'concept':
        return oneOf(search.paths.flatMap((path) => this.conceptIds(key).map((id) => namesRecordQuery(path, id))));
      case 'conceptRecord':
        return oneOf(this.conceptIds(key).map((id) => namesRecordQuery(search.path, id)));
      case 'value':
        return search.labelled ? this.labelledQuery(search.field, key, value) : wholeValueQuery(search.field, value);
    }
  }

  // A scheme or a collection of the thesaurus, which the index names by its id: a picked one is
  // that id, a typed one every one with the text in its label
  private labelledQuery(field: string, key: string, value: PillValue): Query {
    const ids = value.kind === 'record' ? [value.id] : this.resolved.values[key] ?? [];
    return ids.length > 0 ? { terms: { [field]: ids } } : noMatch;
  }

  // The concepts of a pill, as the ways of the records name them
  private conceptIds(key: string): string[] {
    return (this.resolved.concepts[key]?.ids ?? []).map((id) => `thesaurus:${id}`);
  }

  // `ship:*` on the ships is every ship; `profession:*` on the persons is every person with an occupation
  private anyQuery(query: AnyQuery): Query {
    const search = findSearch(query.field, this.tab);
    switch (search?.by) {
      case 'record':
      case 'name':
        return { match_all: {} };
      case 'concept':
        return oneOf(search.paths.map((path) => ({ exists: { field: toTextField(path) } })));
      // `place:*` on the ships is every ship with a place
      case 'link':
        return oneOf([...(search.fields ?? []), ...(search.paths ?? []).map(toTextField)].map((linked) => ({ exists: { field: linked } })));
      case 'years':
        return oneOf([{ exists: { field: search.start } }, { exists: { field: search.end } }]);
      // `country:*` is every place with a country
      case 'value':
        return { exists: { field: toTextField(search.field) } };
      default:
        return noMatch;
    }
  }

  private variants(value: string, expand: boolean): string[] {
    return expand ? this.expansions.get(lower(value)) ?? [] : [];
  }
}

/**
 * A record as a field of another record names it. By its identifier at the end of an address or of
 * a placeholder label, whatever is before it: `…/place:GLOB2_894`, `…/actor:Person_1`, "Person
 * Identified by Person_1". Or by an address of it elsewhere, with or without a slash at the end.
 */
function toReferenceQueries(field: string, { localId, identifiers }: RecordReference): Query[] {
  const addresses = identifiers.filter(isAddress);
  return [
    { regexp: { [field]: { value: `.*[: ]${escapeRegex(localId)}` } } },
    ...(addresses.length > 0 ? [{ terms: { [field]: addresses.flatMap((address) => [address, `${address}/`]) } }] : []),
  ];
}

/**
 * A record as the ways of another record name it: by its id in its index, or by an address of it
 * elsewhere, at any level of a way. So the record is found, and what is below it.
 */
function toWayQueries(path: string, { id, identifiers }: RecordReference): Query[] {
  return [id, ...identifiers.filter(isAddress)].map((name) => namesRecordQuery(path, name));
}

const isAddress = (identifier: string) => identifier.includes('://');

// A name as a whole value of a field, whatever its capitals, or the values that fit a wildcard pattern
function wholeValueQuery(field: string, value: PillValue): Query {
  if (value.kind === 'text' && value.pattern) {
    return { wildcard: { [field]: { value: value.pattern, case_insensitive: true } } };
  }
  return { term: { [field]: { value: value.kind === 'record' ? value.label : value.text, case_insensitive: true } } };
}
