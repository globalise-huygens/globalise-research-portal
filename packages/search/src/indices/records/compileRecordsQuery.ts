import type { AnyQuery, EntityQuery, FieldQuery, TreeQuery } from '@knaw-huc/searchfield';
import type { QueryDslQueryContainer } from '@elastic/elasticsearch/lib/api/types';
import { escapeRegex } from '../../elasticsearch/escapeRegex';
import { overlapsYears } from '../../elasticsearch/yearRange';
import { findSearch, type RecordsSearch } from '../../fields/fieldRegistry';
import { tabDefinitions, type RecordsTab } from '../../fields/tabs';
import { toLookupKey, toPillValue, toRecordId, type PillValue } from '../pills';
import { boosted, distribute, hasWords, lower, noMatch, oneOf } from '../queryParts';
import { nothingResolved, type ResolvedQuery } from '../resolvedQuery';
import { toConceptUris } from './recordUris';
import whyNotSearched from './whyNotSearched';

export type CompileRecordsOptions = {
  tab: RecordsTab;
  // What the pills refer to in the reference data (resolveQuery.server.ts)
  resolved?: ResolvedQuery;
  // The selected spelling variants per plain word or phrase of the query
  expansions?: Record<string, string[]>;
};

type Query = QueryDslQueryContainer;

// Every name and spelling of a record, as text
const names = 'title';
// What separates the words of a name, in a regular expression of Elasticsearch
const wordBreak = '[ ,.;:()\\-]';

/**
 * Turns a query tree into an Elasticsearch query on the records of a tab: persons, places, ships
 * and the other object types. Plain words are searched in the names of the records; how a field is
 * searched comes from the field registry. Null when the tab can't search the query
 * (whyNotSearched.ts).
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
        return search?.by === 'years' ? overlapsYears(search.start, search.end, query.from, query.to) : noMatch;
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
        return clauses.length > 0 ? { bool: { must: clauses.map((clause) => this.part(clause, expand)) } } : noMatch;
      }
      case 'or':
        return oneOf(query.clauses.map((clause) => this.part(clause, expand)));
      case 'not':
        return { bool: { must_not: [this.part(query.clause, expand)] } };
      case 'term':
        return oneOf([
          { match: { [names]: { query: query.value, boost: query.boost } } },
          ...this.otherNames(query.value),
          ...this.variants(query.value, expand).map((variant) => ({ match_phrase: { [names]: { query: variant } } })),
        ]);
      case 'phrase':
        return oneOf([
          { match_phrase: { [names]: { query: query.value, slop: query.proximity, boost: query.boost } } },
          ...this.otherNames(query.value),
          ...this.variants(query.value, expand).map((variant) => ({ match_phrase: { [names]: { query: variant } } })),
        ]);
      case 'regex':
        return { regexp: { [names]: { value: query.value, boost: query.boost } } };
      case 'prefix-wildcard':
        return { prefix: { [names]: { value: lower(query.value), boost: query.boost } } };
      case 'wildcard':
        return { wildcard: { [names]: { value: lower(query.value), boost: query.boost } } };
      case 'fuzzy':
        return { fuzzy: { [names]: { value: lower(query.value), fuzziness: query.distance, boost: query.boost } } };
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

  // The names that a record is also found by, which the index holds as whole values: the rulers of
  // a polity. The value has to be whole words of such a name: `jan` is not in "Panjang"
  private otherNames(value: string): Query[] {
    const { alsoNamed } = tabDefinitions[this.tab];
    const words = `(.*${wordBreak})?${escapeRegex(value.trim())}(${wordBreak}.*)?`;
    return alsoNamed ? [{ regexp: { [alsoNamed]: { value: words, case_insensitive: true } } }] : [];
  }

  private fieldQuery({ field, clause }: FieldQuery): Query {
    const search = findSearch(field, this.tab);
    switch (search?.by) {
      case 'record':
        return clause.type === 'entity' ? this.recordQuery(clause) : this.inNames(clause, false);
      case 'name':
        return this.inNames(clause, false);
      case 'names':
      case 'concept':
      case 'conceptRecord':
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
        return this.recordQuery(query);
      case 'names':
      case 'concept':
      case 'conceptRecord':
        return this.valueQuery(query.field!, search, toPillValue(query)!);
      default:
        return this.inNames(query, false);
    }
  }

  // A record of this tab, by its id
  private recordQuery(record: EntityQuery): Query {
    return { ids: { values: [toRecordId(record.id).documentId] } };
  }

  private valueQuery(
    field: string,
    search: Extract<RecordsSearch, { by: 'names' | 'concept' | 'conceptRecord' }>,
    value: PillValue,
  ): Query {
    const key = toLookupKey(field, value);
    switch (search.by) {
      case 'names': {
        const known = this.resolved.names[key] ?? [value.kind === 'record' ? value.label : value.text];
        return oneOf(known.map((name) => ({ match_phrase: { [names]: { query: name } } })));
      }
      case 'concept': {
        const uris = (this.resolved.concepts[key]?.withNarrower ?? []).flatMap(toConceptUris);
        return uris.length > 0 ? oneOf(search.fields.map((path) => ({ terms: { [path]: uris } }))) : noMatch;
      }
      case 'conceptRecord': {
        const ids = this.resolved.concepts[key]?.withNarrower ?? [];
        return ids.length > 0 ? { ids: { values: ids.map((id) => `thesaurus:${id}`) } } : noMatch;
      }
    }
  }

  // `ship:*` on the ships is every ship; `profession:*` on the persons is every person with an occupation
  private anyQuery(query: AnyQuery): Query {
    const search = findSearch(query.field, this.tab);
    switch (search?.by) {
      case 'record':
      case 'name':
        return { match_all: {} };
      case 'concept':
        return oneOf(search.fields.map((path) => ({ exists: { field: path } })));
      case 'years':
        return { exists: { field: search.start } };
      default:
        return noMatch;
    }
  }

  private variants(value: string, expand: boolean): string[] {
    return expand ? this.expansions.get(lower(value)) ?? [] : [];
  }
}
