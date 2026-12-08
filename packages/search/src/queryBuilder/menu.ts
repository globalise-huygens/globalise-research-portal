import type { FieldKind, QueryEdit } from '@knaw-huc/searchfield';
import { type FieldDefinition, fieldRegistry } from '../fields/fieldRegistry';
import { translationsNotSearchableMessage } from '../indices/documents/queryMessages';
import { canSearchAny } from '../indices/pills';

/** A way to search with a field: one known person, any person, a word in person mentions */
export type MenuWay = {
  label: string;
  // How it is written in a query
  code: string;
  edit: QueryEdit;
};

/** An item of the + menu of the search bar: something to search with */
export type MenuItem = {
  // As the menu shows it: the way it is written in a query, or the name of a thing
  label: string;
  // What it does and a query to try, for the line under the menu
  explanation: string;
  example?: string;
  // What choosing it writes in the bar
  edit: QueryEdit;
  // The field of the registry, for an item that is one
  field?: string;
  // Why it can't be used, for an item that the index can't search yet
  unavailable?: string;
  // The ways to search with the field, for a field with more than one
  ways?: MenuWay[];
  // Whether the values of the field are a hierarchy to pick from: the events, the concepts of the thesaurus
  hasTree?: boolean;
  // For a thing that is mentioned in the text (a person, a place): its own field, and then the
  // fields that belong to it. The second level of the menu
  fields?: MenuItem[];
};

export type MenuRow = {
  label: string;
  // What its items are for, in a few words
  hint: string;
  items: MenuItem[];
};

// How words are matched, anywhere in the text
const matchItems: MenuItem[] = [
  {
    label: '"exact phrase"', explanation: 'These words, in this order and as they are written: without spelling variants.',
    example: '"wilde paarden"', edit: { do: 'wrap', before: '"', after: '"', asValue: true },
  },
  {
    label: '"loose phrase"~1',
    explanation: 'These words with at most one other word between them. A higher number allows more words between them, and another order.',
    example: '"wilde paarden"~1', edit: { do: 'wrap', before: '"', after: '"~1', selects: '1' },
  },
  {
    label: '* any letters',
    explanation: '* stands for any number of letters, also none, anywhere in a word: slav* finds slaven and slavinnen.',
    example: 'slav*', edit: { do: 'append', text: '*', glued: true },
  },
  {
    label: '? one letter', explanation: '? stands for exactly one letter: p?ard finds paard and peard.',
    example: 'p?ard', edit: { do: 'append', text: '?', glued: true },
  },
  {
    label: 'similar~1',
    explanation: 'One letter may differ, or two with ~2. Finds other spellings, and words that were transcribed with an error.',
    example: 'timmerman~1', edit: { do: 'append', text: '~1', glued: true },
  },
];

// How terms are put together. They work on what is selected in the bar
const combineItems: MenuItem[] = [
  {
    label: 'AND', explanation: 'Both terms. Terms next to each other already mean AND.',
    example: 'paard AND zadel', edit: { do: 'join', operator: 'AND' },
  },
  {
    label: 'OR', explanation: 'One of the terms, or both.',
    example: 'paard OR ezel', edit: { do: 'join', operator: 'OR' },
  },
  {
    label: 'NOT', explanation: 'Without the term after it.',
    example: 'paard NOT zadel', edit: { do: 'wrap', before: 'NOT ', asOne: true },
  },
  {
    label: '( )', explanation: 'Terms that belong together, for example to combine OR with other terms.',
    example: '(paard OR ezel) zadel', edit: { do: 'wrap', before: '(', after: ')', asValue: true },
  },
  {
    label: 'within N words',
    explanation: 'Everything between the brackets close together, in any order: at most 5 words apart. Change the 5 to search wider or narrower.',
    example: '(place:Batavia event:Payment)~5', edit: { do: 'wrap', before: '(', after: ')~5', selects: '5' },
  },
  {
    label: 'not as a …',
    explanation: 'A word where it is not tagged as a place, a person, a ship or another kind: batavia as a ship, or in a name.',
    example: 'batavia NOT IN place', edit: { do: 'append', text: 'NOT IN' },
  },
];

/**
 * The + menu of the search bar: everything one can search with, in rows. The fields come from the
 * field registry, in its order, so a field that is added there is in the menu. The mentions are
 * listed per thing (glob-portal-infomodel#122, section 2.2): a person, with the properties of
 * persons at its second level.
 */
export function getMenu(fields: readonly FieldDefinition[] = fieldRegistry): MenuRow[] {
  const inMenu = fields.filter(({ earlier }) => !earlier);
  const ofKinds = (...kinds: FieldKind[]) => inMenu.filter(({ kind }) => kinds.includes(kind));
  const mentions = ofKinds('object', 'property', 'category', 'concept');
  // A field that belongs to a thing that is not there is listed by itself
  const isThing = ({ partOf }: FieldDefinition) => !partOf || !mentions.some(({ name }) => name === partOf);
  // With a thing are the fields that belong to it, whatever their kind: the country of a place
  // is no mention in a text, and it is asked of places
  const things = mentions.filter(isThing).map((field) => toThingItem(field, inMenu.filter((part) => !isThing(part) && part.partOf === field.name)));

  return [
    { label: 'Keywords', hint: 'Words, anywhere in the text', items: matchItems },
    { label: 'Combine', hint: 'How keywords and mentions go together', items: combineItems },
    { label: 'Mentions', hint: 'What is tagged in the text: a person, a place, an event', items: things },
    { label: 'Document metadata', hint: 'What is known about a document as a whole', items: ofKinds('metadata', 'year').filter(isThing).map(toFieldItem) },
    { label: 'Translation', hint: 'The English text', items: ofKinds('translation').map(toFieldItem) },
  ].filter(({ items }) => items.length > 0);
}

/** Every item of a menu: those of its rows, and those of the second level of a thing */
export function getItems(menu: readonly MenuRow[]): MenuItem[] {
  return menu.flatMap(({ items }) => items).flatMap((item) => item.fields ?? [item]);
}

// A thing by its name ("Person"), which writes its own field. Its second level has that field as
// it is written (`person:`), and the fields that belong to it
function toThingItem(field: FieldDefinition, parts: FieldDefinition[]): MenuItem {
  const own = toFieldItem(field);
  return { ...own, label: field.label, fields: [own, ...parts.map(toFieldItem)] };
}

function toFieldItem(field: FieldDefinition): MenuItem {
  const { name, kind, explanation, example, search, suggest } = field;
  // A search in the translation is everything between its brackets
  const brackets = kind === 'translation';
  const isSearchable = search.documents?.by !== 'translation' || search.documents.available;
  const ways = toWays(field);
  // The values of such a field are picked in the menu, which shows them as a tree
  const hasTree = suggest?.from === 'concepts' || suggest?.from === 'events';
  return {
    label: brackets ? `${name}:( … )` : `${name}:`,
    explanation,
    example,
    edit: { do: 'field', name, ...(brackets && { brackets }), ...(hasTree && { picksElsewhere: true }) },
    field: name,
    unavailable: isSearchable ? undefined : translationsNotSearchableMessage,
    // One way is the field itself, unless its other values are in the tree
    ways: ways.length > 1 || (hasTree && ways.length > 0) ? ways : undefined,
    hasTree: hasTree || undefined,
  };
}

// The ways to search what is tagged in the text: a record that the tags were linked to, every tag
// of the kind, and a word inside the tags
function toWays({ name, label, kind, search, suggest }: FieldDefinition): MenuWay[] {
  const isTagged = kind !== 'metadata' && kind !== 'year' && kind !== 'translation';
  const hasRecords = isTagged && suggest?.from === 'records';
  // "Any occupation" is any person: no way of its own
  const hasAny = isTagged && kind !== 'property' && suggest !== undefined && canSearchAny(search.documents);
  const named = label.toLowerCase();
  const ways: (MenuWay | false)[] = [
    hasRecords && { label: `A known ${named}`, code: `${name}:`, edit: { do: 'field', name } },
    hasAny && { label: `Any ${named}`, code: `${name}:*`, edit: { do: 'term', text: `${name}:*`, field: name } },
    hasRecords && search.documents?.by === 'annotation'
      && { label: `A word in ${named} mentions`, code: `${name}:*…*`, edit: { do: 'field', name, wildcards: true } },
  ];
  return ways.filter((way) => way !== false);
}
