import type { FieldKind, QueryEdit } from '@knaw-huc/searchfield';
import { type FieldDefinition, fieldRegistry } from '../fields/fieldRegistry';
import { translationsNotSearchableMessage } from '../indices/documents/queryMessages';

/** An item of the + menu of the search bar: something to search with */
export type MenuItem = {
  // As the menu shows it: the way it is written in a query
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
};

export type MenuRow = {
  label: string;
  items: MenuItem[];
};

// How words are matched
const matchItems: MenuItem[] = [
  {
    label: '"exact phrase"', explanation: 'These words, in this order.',
    example: '"wilde paarden"', edit: { do: 'wrap', before: '"', after: '"', asValue: true },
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
 * field registry, in its order, so a field that is added there is in the menu.
 */
export function getMenu(fields: readonly FieldDefinition[] = fieldRegistry): MenuRow[] {
  const ofKinds = (...kinds: FieldKind[]) =>
    fields.filter(({ kind, earlier }) => !earlier && kinds.includes(kind)).map(toFieldItem);

  return [
    { label: 'Match', items: matchItems },
    { label: 'Combine', items: combineItems },
    { label: 'Documents', items: ofKinds('metadata', 'year') },
    { label: 'Mentions', items: ofKinds('object', 'property', 'category', 'concept') },
    { label: 'Translation', items: ofKinds('translation') },
  ].filter(({ items }) => items.length > 0);
}

function toFieldItem({ name, kind, explanation, example, search }: FieldDefinition): MenuItem {
  // A search in the translation is everything between its brackets
  const brackets = kind === 'translation';
  const isSearchable = search.documents.by !== 'translation' || search.documents.available;
  return {
    label: brackets ? `${name}:( … )` : `${name}:`,
    explanation,
    example,
    edit: { do: 'field', name, brackets },
    field: name,
    unavailable: isSearchable ? undefined : translationsNotSearchableMessage,
  };
}
