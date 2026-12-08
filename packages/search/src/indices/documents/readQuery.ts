import type { AnyQuery, EntityQuery, FieldQuery, TreeQuery } from '@knaw-huc/searchfield';
import { eventCategories, findEventCategory, findEventType } from '../../fields/annotationTypes';
import {
  type DocumentsSearch, type FieldDefinition, findField, getAnnotationFields, toFieldName,
} from '../../fields/fieldRegistry';
import { hasWords } from '../queryParts';
import whyNotSearched from '../whyNotSearched';

type Conjunction = 'and' | 'or';
type YearQuery = Extract<TreeQuery, { type: 'year' }>;
type NotQuery = Extract<TreeQuery, { type: 'not' }>;
type PatternQuery = Extract<TreeQuery, { type: 'prefix-wildcard' | 'wildcard' | 'fuzzy' | 'regex' }>;

/**
 * A query in a sentence, as the documents are searched (glob-portal-infomodel#122, section 2.3):
 * `(place:Batavia event:Payment)~5 year:1680-1690` is “Documents with “Batavia” (as a place)
 * within 5 words of a payment, from 1680–1690”. What the user wrote is in quotes; the rest says
 * how it is searched. What a field finds comes from the field registry, so a new field is read
 * without a change here. Empty for a query without words, for one that is not read, and for one
 * that the documents don't search: it has a field that is about records alone (`country:`).
 */
export default function readQuery(query: TreeQuery | undefined): string {
  if (!query || some(query, isNotRead) || whyNotSearched(query, 'documents')) {
    return '';
  }
  const clauses = clausesOf(spreadFields(query));
  // The years of the documents end the sentence
  const years = clauses.filter(isYear);
  const content = readClauses(clauses.filter((clause) => !isYear(clause)), { wanted: 'with ', unwanted: 'without ' });
  const period = years.length > 0 ? `from ${years.map(readYears).join(' and ')}` : '';
  return content || period ? `Documents ${[content, period].filter(Boolean).join(', ')}` : '';
}

const isYear = (query: TreeQuery): query is YearQuery => query.type === 'year';
const isNot = (query: TreeQuery): query is NotQuery => query.type === 'not';
const isPattern = (query: TreeQuery): query is PatternQuery =>
  ['prefix-wildcard', 'wildcard', 'fuzzy', 'regex'].includes(query.type);
const hasLetters = (text: string) => /[\p{L}\p{N}]/u.test(text);
const searchOf = (field: string): DocumentsSearch | undefined => findField(field)?.search.documents;

// The parts of a query that all have to be found, also those in brackets of their own: "(a b) c"
// is a, b and c. A part of only punctuation is no word in the index
function clausesOf(query: TreeQuery): TreeQuery[] {
  if (query.type === 'and') {
    return query.clauses.flatMap(clausesOf);
  }
  return hasWords(query) ? [query] : [];
}

// The alternatives of a query, also those in brackets of their own
function alternativesOf(query: TreeQuery): TreeQuery[] {
  return query.type === 'or' ? query.clauses.flatMap(alternativesOf) : [query];
}

function partsOf(query: TreeQuery): TreeQuery[] {
  switch (query.type) {
    case 'and':
    case 'or':
    case 'proximity':
    case 'near':
      return query.clauses;
    case 'not':
    case 'field':
      return [query.clause];
    case 'not-in':
    case 'containing':
    case 'notcontaining':
      return [query.clause, query.container];
    default:
      return [];
  }
}

function some(query: TreeQuery, test: (part: TreeQuery) => boolean): boolean {
  return test(query) || partsOf(query).some((part) => some(part, test));
}

/**
 * What the search finds nothing for, or searches in another way than it is written, without a
 * message: quotes or brackets with no word between them, a pill as the value of a title, and
 * the earlier `containing(field, …)` with a field that is no text of the document. A query with
 * such a part has no sentence.
 */
function isNotRead(query: TreeQuery): boolean {
  switch (query.type) {
    case 'phrase':
    case 'regex':
      return !hasLetters(query.value);
    case 'and':
    case 'or':
    case 'proximity':
    case 'near':
      return !query.clauses.some(hasWords);
    case 'field': {
      const search = searchOf(query.field);
      return Boolean(search && isText(search)) && some(query.clause, (part) => part.type === 'entity');
    }
    case 'containing':
    case 'notcontaining': {
      const search = query.container.type === 'term' ? searchOf(toMetadataField(query.container.value)) : undefined;
      return query.container.type === 'term' && search?.by !== 'text' && search?.by !== 'keyword';
    }
    default:
      return false;
  }
}

// The field that the earlier `containing(title, missive)` names with its first word
const toMetadataField = (name: string) => toFieldName(name) ?? name;

// A field whose value is a search in a text of the document: its title, its translation
function isText(search: DocumentsSearch): boolean {
  return search.by === 'text' || search.by === 'translation';
}

// A field whose value is words in a text of the document, or a part of a description of it
function readsInside(search: DocumentsSearch): boolean {
  return isText(search) || (search.by === 'keyword' && search.match === 'contains');
}

/**
 * The field of a value in brackets goes to each part of the value, where the search does the
 * same: `event:(Payment OR Purchase)` is either event. `inText`: inside `( … )~N` or next to
 * NOT IN, where a part of the query is a place in the text. The earlier
 * `containing(title, missive)` is `title:missive`.
 */
function spreadFields(query: TreeQuery, inText = false): TreeQuery {
  switch (query.type) {
    case 'and':
    case 'or':
      return { ...query, clauses: query.clauses.map((clause) => spreadFields(clause, inText)) };
    case 'proximity':
    case 'near':
      return { ...query, clauses: query.clauses.map((clause) => spreadFields(clause, true)) };
    case 'not':
      return { ...query, clause: spreadFields(query.clause, inText) };
    case 'not-in':
      return { ...query, clause: spreadFields(query.clause, true), container: spreadFields(query.container, true) };
    case 'containing':
    case 'notcontaining': {
      const { container, clause, span } = query;
      if (container.type !== 'term') {
        return { ...query, clause: spreadFields(clause, true), container: spreadFields(container, true) };
      }
      const inField = spreadField({ type: 'field', field: toMetadataField(container.value), clause, span }, inText);
      return query.type === 'containing' ? inField : { type: 'not', clause: inField, span };
    }
    case 'field':
      return spreadField(query, inText);
    default:
      return query;
  }
}

function spreadField(query: FieldQuery, inText: boolean): TreeQuery {
  const search = searchOf(query.field);
  const { clause } = query;
  if (!search || !['and', 'or', 'not'].includes(clause.type)) {
    return query;
  }
  const withField = (part: TreeQuery): FieldQuery => ({ ...query, clause: part });

  // Any of the values, whatever is between them: names and ids, and in the text a concept or an
  // event, which is one place there
  const takesAnyValue = ['names', 'annotationType', 'token'].includes(search.by)
    || (inText && (search.by === 'concept' || search.by === 'event'));
  const values = takesAnyValue ? toValues(clause) : undefined;
  if (values) {
    return values.length === 1 ? withField(values[0]) : { type: 'or', clauses: values.map(withField), span: query.span };
  }
  // Each value as it is combined in the brackets. The words in a tagged person stay together
  if (search.by === 'concept' || search.by === 'event' || search.by === 'keyword') {
    return spreadOver(clause, withField);
  }
  return query;
}

function spreadOver(clause: TreeQuery, withField: (part: TreeQuery) => TreeQuery): TreeQuery {
  switch (clause.type) {
    case 'and':
    case 'or':
      return { ...clause, clauses: clause.clauses.map((part) => spreadOver(part, withField)) };
    case 'not':
      return { ...clause, clause: spreadOver(clause.clause, withField) };
    default:
      return withField(clause);
  }
}

// The values between brackets, when there is no NOT among them
function toValues(clause: TreeQuery): TreeQuery[] | undefined {
  if (clause.type !== 'and' && clause.type !== 'or') {
    return clause.type === 'not' ? undefined : [clause];
  }
  const values = clause.clauses.map(toValues);
  return values.every((value): value is TreeQuery[] => value !== undefined) ? values.flat() : undefined;
}

// What has to be found and, after it, what must not be: "a and b, but not c"
function readClauses(clauses: TreeQuery[], lead = { wanted: '', unwanted: 'not ' }): string {
  const wanted = clauses.filter((clause) => !isNot(clause));
  // What is not wanted is one thing each: "not (a and b)" is not "not a and b"
  const unwanted = toList(clauses.filter(isNot).map(({ clause }) => clause), 'or');
  if (wanted.length === 0) {
    return unwanted && `${lead.unwanted}${unwanted}`;
  }
  const found = wanted.length === 1 ? read(wanted[0]) : toList(wanted, 'and');
  return `${lead.wanted}${found}${unwanted && `, but not ${unwanted}`}`;
}

function read(query: TreeQuery): string {
  switch (query.type) {
    case 'and':
      return readClauses(clausesOf(query));
    case 'or':
      return toList(alternativesOf(query), 'or');
    case 'not':
      return `not ${inBrackets(query.clause)}`;
    case 'term':
      return quote(query.value);
    case 'phrase':
      return readPhrase(query.value, query.proximity);
    case 'prefix-wildcard':
    case 'wildcard':
    case 'fuzzy':
    case 'regex':
      return readPattern(query, 'words');
    case 'field':
      return readField(query);
    case 'entity':
      return readPicked(query);
    case 'any':
      return readAny(query);
    case 'year':
      return `a date in ${readYears(query)}`;
    case 'proximity':
    case 'near': {
      const clauses = query.clauses.filter(hasWords);
      const distance = `within ${toWords(query.distance)} of`;
      if (clauses.length < 2) {
        return clauses.map(read).join('');
      }
      return clauses.length === 2
        ? `${inBrackets(clauses[0])} ${distance} ${inBrackets(clauses[1])}`
        : `${toList(clauses, 'and')} ${distance} each other`;
    }
    case 'not-in':
    case 'notcontaining':
      return `${inBrackets(query.clause)} (not ${readContainer(query.container)})`;
    case 'containing':
      return `${inBrackets(query.clause)} (${readContainer(query.container)})`;
  }
}

const toWords = (count: number) => `${count} ${count === 1 ? 'word' : 'words'}`;

// "a, b and c". A part with parts of its own is in brackets, as in the query
function toList(clauses: TreeQuery[], conjunction: Conjunction): string {
  const items = clauses.map(inBrackets);
  if (items.length < 2) {
    return items.join('');
  }
  // A comma keeps apart what reads as more than one thing: "a within 5 words of b, and c"
  const beforeLast = clauses.some(readsAsMore) ? `, ${conjunction} ` : ` ${conjunction} `;
  return `${items.slice(0, -1).join(', ')}${beforeLast}${items[items.length - 1]}`;
}

function inBrackets(query: TreeQuery): string {
  const isGroup = query.type === 'or' || (query.type === 'and' && clausesOf(query).length > 1);
  return isGroup ? `(${read(query)})` : read(query);
}

// Words near each other, and words in a text of the document: what follows could be read as part of them
function readsAsMore(query: TreeQuery): boolean {
  if (query.type === 'field') {
    const search = searchOf(query.field);
    return Boolean(search && readsInside(search));
  }
  return query.type === 'proximity' || query.type === 'near';
}

// A phrase in quotes is searched as it is written, without spelling variants
function readPhrase(value: string, proximity?: number): string {
  if (proximity !== undefined) {
    return `the words ${quote(value)} within ${toWords(proximity)} of each other`;
  }
  return `the exact ${/\s/.test(value.trim()) ? 'phrase' : 'word'} ${quote(value)}`;
}

// A word with a wildcard or a `~`. `what` is what it stands for: words, or "a place"
function readPattern(query: PatternQuery, what: string): string {
  switch (query.type) {
    case 'prefix-wildcard':
      return `${what} starting with ${quote(query.value)}`;
    case 'wildcard': {
      // `*javaans*` and `*javaans`; any other pattern is shown as it is written
      const ending = /^\*([^*?\\]+)(\*?)$/.exec(query.value);
      return ending
        ? `${what} ${ending[2] ? 'containing' : 'ending with'} ${quote(ending[1])}`
        : `${what} matching ${quote(query.value)}`;
    }
    case 'fuzzy': {
      const { distance } = query;
      const difference = distance === undefined ? '' : ` (at most ${distance} ${distance === 1 ? 'letter' : 'letters'} different)`;
      return `${what} like ${quote(query.value)}${difference}`;
    }
    case 'regex':
      return `${what} matching the pattern ${quote(query.value)}`;
  }
}

function readField({ field, clause }: FieldQuery): string {
  const definition = findField(field);
  const search = definition?.search.documents;
  if (!definition || !search) {
    return read(clause);
  }
  const noun = toNoun(definition);
  if (isText(search)) {
    return `${inBrackets(clause)} in the ${noun}`;
  }

  const written = toWritten(clause);
  if (written === undefined) {
    // A word with a wildcard is the value: "a place starting with …". Words in brackets are
    // inside one mention: "(“jan” and “pietersz”) (as a person)"
    return isPattern(clause) ? readPattern(clause, withArticle(noun)) : `${inBrackets(clause)} (as ${withArticle(noun)})`;
  }
  if (search.by === 'event') {
    return readEvent(written);
  }
  if (clause.type !== 'entity') {
    // Words inside a tagged person; a picked person is the record, in every spelling
    if (search.by === 'annotation') {
      return `${quote(written)} (as ${withArticle(noun)})`;
    }
    if (readsInside(search)) {
      return `${quote(written)} in the ${noun}`;
    }
  }
  return `the ${noun} ${quote(written)}`;
}

// The text of a value that is searched as it is: a word, a phrase, the label of a picked suggestion
function toWritten(clause: TreeQuery): string | undefined {
  switch (clause.type) {
    case 'term':
      return clause.value;
    case 'phrase':
      return clause.proximity === undefined ? clause.value : undefined;
    case 'entity':
      return clause.label;
    default:
      return undefined;
  }
}

// A picked suggestion of a type that is no field, or of a field with a text, is searched as its label
function readPicked(query: EntityQuery): string {
  const search = query.field ? searchOf(query.field) : undefined;
  return query.field && search && !isText(search)
    ? readField({ type: 'field', field: query.field, clause: query, span: query.span })
    : quote(query.label);
}

function readEvent(name: string): string {
  const eventType = findEventType(name);
  if (eventType) {
    return withArticle(eventType.label.toLowerCase());
  }
  const category = findEventCategory(name);
  return category ? `an event of the category ${quote(eventCategories[category].label)}` : `the event ${quote(name)}`;
}

// `ship:*`: any tagged ship. `translation:*`: the documents that have a translation
function readAny({ field }: AnyQuery): string {
  const definition = findField(field);
  if (!definition) {
    return `any ${field}`;
  }
  return definition.search.documents?.by === 'translation'
    ? withArticle(toNoun(definition))
    : `any ${toNoun(toAnnotated(definition))}`;
}

// What a word is part of, or not: "as a place" for `place:*`, "as part of …" for a value
function readContainer(container: TreeQuery): string {
  const definition = container.type === 'any' ? findField(container.field) : undefined;
  return definition ? `as ${withArticle(toNoun(toAnnotated(definition)))}` : `as part of ${inBrackets(container)}`;
}

/**
 * The field that stands for the annotations that "any" of a field finds: `profession:*` is
 * every tagged person, with or without an occupation, so it reads "any person"
 */
function toAnnotated(definition: FieldDefinition): FieldDefinition {
  const search = definition.search.documents;
  const type = search?.by === 'annotation' ? search.annotationType : search?.by === 'concept' ? search.anyAnnotationType : undefined;
  const ofType = getAnnotationFields().find(({ search: { documents } }) =>
    documents?.by === 'annotation' && documents.annotationType === type);
  return ofType ?? definition;
}

const readYears = ({ from, to }: YearQuery) => (from === to ? `${from}` : `${from}–${to}`);

// The label of a field in a sentence: "occupation". The translation is English, with its capital
function toNoun({ label, kind }: FieldDefinition): string {
  return kind === 'translation' ? label : label.toLowerCase();
}

const quote = (text: string) => `“${text}”`;

function withArticle(noun: string): string {
  if (noun.startsWith('other ')) {
    return `an${noun}`;
  }
  return `${/^[aeiou]/i.test(noun) ? 'an' : 'a'} ${noun}`;
}
