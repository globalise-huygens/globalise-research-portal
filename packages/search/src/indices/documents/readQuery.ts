import type { AnyQuery, EntityQuery, FieldQuery, TreeQuery } from '@knaw-huc/searchfield';
import { eventCategories, findEventCategory, findEventType } from '../../fields/annotationTypes';
import { type DocumentsSearch, type FieldDefinition, findField, toFieldName } from '../../fields/fieldRegistry';
import { hasWords } from '../queryParts';

type Conjunction = 'and' | 'or';
type YearQuery = Extract<TreeQuery, { type: 'year' }>;
type NotQuery = Extract<TreeQuery, { type: 'not' }>;

/**
 * A query in a sentence, as the documents are searched (glob-portal-infomodel#122, section 2.3):
 * `(place:Batavia event:Payment)~5 year:1680-1690` is “Documents with “Batavia” (as a place)
 * within 5 words of a payment, from 1680–1690”. What the user wrote is in quotes; the rest says
 * how it is searched. What a field finds comes from the field registry, so a new field is read
 * without a change here. Empty for a query without words.
 */
export default function readQuery(query: TreeQuery | undefined): string {
  const clauses = query ? clausesOf(spreadFields(query)) : [];
  // The years of the documents end the sentence
  const years = clauses.filter(isYear);
  const content = readClauses(clauses.filter((clause) => !isYear(clause)), { wanted: 'with ', unwanted: 'without ' });
  const period = years.length > 0 ? `from ${years.map(readYears).join(' and ')}` : '';
  if (!content && !period) {
    return '';
  }
  return `Documents ${[content, period].filter(Boolean).join(', ')}`;
}

const isYear = (query: TreeQuery): query is YearQuery => query.type === 'year';
const isNot = (query: TreeQuery): query is NotQuery => query.type === 'not';

// The parts of a query that all have to be found. A part of only punctuation is no word in the index
function clausesOf(query: TreeQuery): TreeQuery[] {
  return (query.type === 'and' ? query.clauses : [query]).filter(hasWords);
}

/**
 * The field of a value in brackets goes to each part of the value: `event:(Payment OR Purchase)`
 * is either event. Not for a field with a text of its own, a title or the translation: its value
 * is a search in that text. The earlier `containing(title, missive)` is `title:missive`.
 */
function spreadFields(query: TreeQuery): TreeQuery {
  switch (query.type) {
    case 'and':
    case 'or':
    case 'proximity':
    case 'near':
      return { ...query, clauses: query.clauses.map(spreadFields) };
    case 'not':
      return { ...query, clause: spreadFields(query.clause) };
    case 'not-in':
      return { ...query, clause: spreadFields(query.clause), container: spreadFields(query.container) };
    case 'containing':
    case 'notcontaining': {
      const { container, clause, span } = query;
      if (container.type !== 'term') {
        return { ...query, clause: spreadFields(clause), container: spreadFields(container) };
      }
      const inField = spreadFields({ type: 'field', field: toFieldName(container.value) ?? container.value, clause, span });
      return query.type === 'containing' ? inField : { type: 'not', clause: inField, span };
    }
    case 'field': {
      const { clause } = query;
      const search = findField(query.field)?.search.documents;
      if (!search || isText(search)) {
        return query;
      }
      if (clause.type === 'and' || clause.type === 'or') {
        return { ...clause, clauses: clause.clauses.map((part) => spreadFields({ ...query, clause: part })) };
      }
      return clause.type === 'not' ? { ...clause, clause: spreadFields({ ...query, clause: clause.clause }) } : query;
    }
    default:
      return query;
  }
}

// A field whose value is searched as words in a text of the document: its title, its translation
function isText(search: DocumentsSearch): boolean {
  return search.by === 'text' || search.by === 'translation' || (search.by === 'keyword' && search.match === 'contains');
}

// What has to be found and, after it, what must not be: "a and b, but not c"
function readClauses(clauses: TreeQuery[], lead = { wanted: '', unwanted: 'not ' }): string {
  const wanted = clauses.filter((clause) => !isNot(clause));
  const unwanted = clauses.filter(isNot).map(({ clause }) => clause);
  if (wanted.length === 0) {
    return unwanted.length > 0 ? `${lead.unwanted}${toList(unwanted, 'or')}` : '';
  }
  return `${lead.wanted}${toList(wanted, 'and')}${unwanted.length > 0 ? `, but not ${toList(unwanted, 'or')}` : ''}`;
}

function read(query: TreeQuery): string {
  switch (query.type) {
    case 'and':
      return readClauses(clausesOf(query));
    case 'or':
      return toList(query.clauses, 'or');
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
      const distance = `within ${query.distance} ${query.distance === 1 ? 'word' : 'words'} of`;
      return clauses.length === 2
        ? `${inBrackets(clauses[0])} ${distance} ${inBrackets(clauses[1])}`
        : `${toList(clauses, 'and')}${clauses.length > 1 ? ` ${distance} each other` : ''}`;
    }
    case 'not-in':
      return `${inBrackets(query.clause)} (not ${readContainer(query.container)})`;
    case 'containing':
      return `${inBrackets(query.clause)} (${readContainer(query.container)})`;
    case 'notcontaining':
      return `${inBrackets(query.clause)} (not ${readContainer(query.container)})`;
  }
}

// "a, b and c". A part with parts of its own is in brackets, as in the query
function toList(clauses: TreeQuery[], conjunction: Conjunction): string {
  if (clauses.length === 1) {
    return read(clauses[0]);
  }
  const items = clauses.map(inBrackets);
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
    const search = findField(query.field)?.search.documents;
    return Boolean(search && isText(search));
  }
  return query.type === 'proximity' || query.type === 'near';
}

// A phrase in quotes is searched as it is written, without spelling variants
function readPhrase(value: string, proximity?: number): string {
  if (proximity !== undefined) {
    return `the words ${quote(value)} within ${proximity} ${proximity === 1 ? 'word' : 'words'} of each other`;
  }
  return `the exact ${/\s/.test(value.trim()) ? 'phrase' : 'word'} ${quote(value)}`;
}

type PatternQuery = Extract<TreeQuery, { type: 'prefix-wildcard' | 'wildcard' | 'fuzzy' | 'regex' }>;

const isPattern = (query: TreeQuery): query is PatternQuery =>
  ['prefix-wildcard', 'wildcard', 'fuzzy', 'regex'].includes(query.type);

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

// A field with one value: a word, a phrase, a word with a wildcard, or a picked suggestion
function readField({ field, clause }: FieldQuery): string {
  const definition = findField(field);
  if (!definition) {
    return read(clause);
  }
  const search = definition.search.documents;
  const noun = toNoun(definition);
  if (isText(search)) {
    return `${clause.type === 'entity' ? quote(clause.label) : inBrackets(clause)} in the ${noun}`;
  }

  const written = toWritten(clause);
  if (written === undefined) {
    return isPattern(clause) ? readPattern(clause, withArticle(noun)) : `${inBrackets(clause)} (as ${withArticle(noun)})`;
  }
  if (search.by === 'event') {
    return readEvent(written);
  }
  // Words inside a tagged person; a picked person is the record, in every spelling
  if (search.by === 'annotation' && clause.type !== 'entity') {
    return `${quote(written)} (as ${withArticle(noun)})`;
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

// A picked suggestion of a type that is no field is searched as its label
function readPicked(query: EntityQuery): string {
  return query.field && findField(query.field)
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
  const noun = toNoun(definition);
  return definition.search.documents.by === 'translation' ? withArticle(noun) : `any ${noun}`;
}

// What a word is part of, or not: "as a place" for `place:*`, "as part of …" for a value
function readContainer(container: TreeQuery): string {
  const definition = container.type === 'any' ? findField(container.field) : undefined;
  return definition ? `as ${withArticle(toNoun(definition))}` : `as part of ${read(container)}`;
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
