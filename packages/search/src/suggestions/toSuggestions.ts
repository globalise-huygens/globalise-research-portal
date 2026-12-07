import type { Suggestion, Suggestions, Typing } from '@knaw-huc/searchfield';
import { type FieldDefinition, fieldRegistry, findField, getAnnotationFields } from '../fields/fieldRegistry';
import { toNameContainsLabel } from '../fields/pillChoices';
import { recordsTabs } from '../fields/tabs';
import { canSearchAny } from '../indices/pills';
import { toFieldText } from './pillText';
import { minimumLength } from './suggestionTypes';
import type { FoundSuggestion, Hierarchy, HierarchyNode, SuggestRequest, SuggestResponse } from './suggestionTypes';

// A concept can sit in many places; more than this does not fit under its name
const maxPaths = 2;

const fieldsSection = 'Search fields';

// The last line of a list that can be longer: picking it asks for the longer list
const moreOption: Suggestion = {
  label: 'Show more suggestions',
  detail: 'or type more letters to narrow them down',
  section: 'More',
  pick: { do: 'more' },
};

/**
 * What to ask the server for what is typed; undefined when there is nothing to look up. `more`:
 * how many times a longer list was asked for.
 */
export function toSuggestRequest(typing: Typing, more = 0): SuggestRequest | undefined {
  const text = typing.text.trim();
  const longer = more > 0 ? { more } : {};
  switch (typing.kind) {
    case 'value':
      return text.length >= minimumLength || text === '' ? { text, field: typing.field, ...longer } : undefined;
    case 'words':
      return text.length >= minimumLength ? { text, ...longer } : undefined;
    case 'container':
      // The fields are in the registry
      return undefined;
  }
}

/**
 * The list for what is typed. First how the text is searched as it is, so that Enter searches.
 * Then what the registry knows: the fields with that name, "Any person". Then what the server
 * found, grouped by field, and for a concept or event what is above and below the best match.
 */
export function toSuggestions(typing: Typing, response?: SuggestResponse): Suggestions {
  switch (typing.kind) {
    case 'value':
      return forValue(typing, response);
    case 'words':
      return forWords(typing, response);
    case 'container':
      return forContainer(typing);
  }
}

function forWords(typing: Extract<Typing, { kind: 'words' }>, response?: SuggestResponse): Suggestions {
  const text = typing.text.trim();
  const isOneWord = !text.includes(' ');
  const found = response?.groups ?? [];
  // The groups can be for the last word only, when no name has all the words
  const matched = response?.text ?? text;

  const options: Suggestion[] = [
    {
      label: `Search for the ${isOneWord ? 'word' : 'words'} “${text}”`,
      detail: 'in the text of the documents',
      pick: { do: 'search' },
    },
    ...(isOneWord && text.length >= minimumLength ? findFieldsNamed(text).flatMap((field) => toFieldOptions(field)) : []),
    ...found.flatMap(({ field, suggestions }) => {
      const definition = findField(field);
      const section = definition?.suggest?.heading ?? field;
      return [
        ...suggestions.map((suggestion) => ({ ...toOption(suggestion, { namesField: true }), section })),
        ...(definition?.suggest?.from === 'records' ? [toNameContainsOption(definition, matched, section)] : []),
      ];
    }),
    ...(response?.hasMore ? [moreOption] : []),
  ];
  // Without anything to pick the list is of no use: the words are searched with Enter as they are
  return options.length > 1 ? { from: typing.from + typing.text.lastIndexOf(matched), options } : { options: [] };
}

function forValue(typing: Extract<Typing, { kind: 'value' }>, response?: SuggestResponse): Suggestions {
  const text = typing.text.trim();
  const field = findField(typing.field);
  if (!field) {
    return { options: [] };
  }
  const section = field.suggest?.heading ?? field.label;
  const { hierarchy } = response ?? {};

  // The first line is selected when the list opens, and Enter picks it: it is always the query as
  // it is typed, also when the value is still to come, so that Enter never writes something else
  const asTyped: Suggestion = text
    ? {
      label: !text.includes(' ') && field.suggest?.from === 'records' ? toNameContainsLabel(field, text) : 'Search as typed',
      detail: `${field.name}:${text}`,
      pick: { do: 'search' },
    }
    : { label: `Type a value for “${field.name}:”`, detail: 'or pick one', pick: { do: 'search' } };

  const options: Suggestion[] = [
    asTyped,
    ...(text ? [] : toFieldOptions(field, { isWritten: true })),
    ...(response?.groups ?? []).flatMap(({ suggestions }) => suggestions.map((suggestion) => ({ ...toOption(suggestion), section }))),
    // Before the tree, which is about the first of these and not a part of their list
    ...(response?.hasMore ? [moreOption] : []),
    ...(hierarchy ? toTreeOptions(hierarchy) : []),
  ];
  return options.some(({ pick }) => pick.do !== 'search') ? { options } : { options: [] };
}

// After `NOT IN`: the kinds of annotation that the text before it can be "not in", by the start of
// their name. The first line is the query as it is typed, as for a value
function forContainer(typing: Extract<Typing, { kind: 'container' }>): Suggestions {
  const section = 'Not where it is tagged as';
  const options = getAnnotationFields()
    .filter((field) => isNamed(field, typing.text))
    .map((field): Suggestion => ({
      label: field.label,
      detail: `NOT IN ${field.name}`,
      section,
      type: field.name,
      pick: { do: 'write', text: `${field.name} ` },
    }));
  const asTyped: Suggestion = typing.text
    ? { label: 'Search as typed', detail: `NOT IN ${typing.text}`, pick: { do: 'search' } }
    : { label: 'Pick what the text is not tagged as', detail: 'or type a field', pick: { do: 'search' } };
  return options.length > 0 ? { options: [asTyped, ...options] } : { options: [] };
}

/**
 * The list for a concept or event that was opened: a tree with what is above it, itself, and what
 * is below it. ← goes to what is above it, or back to the list for what is typed.
 */
export function toOpenedSuggestions(hierarchy?: Hierarchy): Suggestions {
  if (!hierarchy) {
    return { options: [] };
  }
  const parent = toParentKey(hierarchy.of) ?? '';
  return { options: toTreeOptions(hierarchy, { isOpened: true }).map((option) => ({ ...option, parent })) };
}

/**
 * Where a concept or event sits, as a tree to pick from: the ones above it, each a level deeper
 * than the one before, itself, and the ones below it. So a whole group or a part of it can be
 * searched instead. `isOpened`: the list is that of the concept itself, so it can't be opened again.
 */
function toTreeOptions({ of, broader, narrower }: Hierarchy, { isOpened = false } = {}): Suggestion[] {
  const above = toLinesAbove(of.paths ?? [], new Map(broader.map((suggestion) => [suggestion.id, suggestion])));
  // Under the last line above it: the end of the path that it is shown under
  const depth = above.length > 0 ? above[above.length - 1].depth + 1 : 0;
  const section = `Where “${of.label}” sits`;

  return [
    ...above.map(({ suggestion, depth: level }) => ({ ...toOption(suggestion, { inTree: true }), depth: level })),
    { ...toOption(of, { inTree: true }), depth, isCurrent: true, ...(isOpened && { opens: undefined }) },
    ...narrower.map((suggestion) => ({ ...toOption(suggestion, { inTree: true }), depth: depth + 1 })),
  ].map((option) => ({ ...option, section }));
}

type TreeLine = { suggestion: FoundSuggestion; depth: number };

/**
 * The concepts above a concept as the lines of a tree, each right under the one it sits in. A
 * concept can sit under more than one: what its paths share is one line, and the path that it is
 * shown under, its first, comes last, so that the concept itself follows the end of it. A concept
 * on a path that is not among `known` has no line; what is below it moves up a level.
 */
function toLinesAbove(paths: readonly HierarchyNode[][], known: ReadonlyMap<string, FoundSuggestion>, depth = 0): TreeLine[] {
  // The first concepts of the paths, each with what follows it on its paths
  const branches = new Map<string, HierarchyNode[][]>();
  for (const [first, ...rest] of paths.filter((path) => path.length > 0)) {
    branches.set(first.id, [...(branches.get(first.id) ?? []), rest]);
  }
  const ownFirst = paths[0]?.[0]?.id;
  const ordered = [...branches].sort(([a], [b]) => Number(a === ownFirst) - Number(b === ownFirst));

  return ordered.flatMap(([id, rest]) => {
    const suggestion = known.get(id);
    return [...(suggestion ? [{ suggestion, depth }] : []), ...toLinesAbove(rest, known, suggestion ? depth + 1 : depth)];
  });
}

// `inTree`: the suggestion is a line of a tree, which shows where it sits
function toOption(suggestion: FoundSuggestion, { namesField = false, inTree = false } = {}): Suggestion {
  const { field, id, label, value, also, hasNarrower, isState } = suggestion;
  const paths = inTree ? [] : suggestion.paths ?? [];
  const shownPaths = paths.slice(0, maxPaths).map((path) => path.map((node) => node.label).join(' › '));
  const morePaths = paths.length > maxPaths ? `+${paths.length - maxPaths} more` : undefined;
  // Among other kinds of suggestions an event says that it is one: "Event: Payment"
  const kind = namesField && value !== undefined && findField(field)?.suggest?.from === 'events' ? `${findField(field)!.label}: ` : '';

  return {
    label: `${kind}${label}`,
    detail: toCountText(suggestion),
    note: [also, ...shownPaths, morePaths, isState && 'static event'].filter(Boolean).join(' · ') || undefined,
    type: field,
    pick: value === undefined
      ? { do: 'pill', type: field, id, label }
      : { do: 'write', text: `${toFieldText(field, value)} ` },
    opens: hasNarrower ? toOpenKey(field, id) : undefined,
    parent: toParentKey(suggestion),
  };
}

function toNameContainsOption(field: FieldDefinition, text: string, section: string): Suggestion {
  return {
    label: toNameContainsLabel(field, text),
    detail: toFieldText(field.name, text),
    section,
    pick: { do: 'write', text: `${toFieldText(field.name, text)} ` },
  };
}

// The fields whose name, other name or label starts with the word: `pers` is `person`, `occ` is `profession`
function findFieldsNamed(word: string): FieldDefinition[] {
  return fieldRegistry.filter((field) => field.suggest && isNamed(field, word));
}

function isNamed({ name, aliases = [], label }: FieldDefinition, word: string): boolean {
  const start = word.toLowerCase();
  return [name, ...aliases, label].some((known) => known.toLowerCase().startsWith(start));
}

/**
 * The ways to search with a field: by its own value and, for persons, by their occupation, status
 * and ethno-religious appellation (glob-portal-infomodel#123), and "any" of it. `isWritten`: the
 * name of the field is in the bar already, so only the other ways are listed.
 */
function toFieldOptions(field: FieldDefinition, { isWritten = false } = {}): Suggestion[] {
  const write = (text: string, thenSuggest = false) => ({ do: 'write' as const, text, thenSuggest });
  const properties = getPropertiesOf(field);
  const name = field.label.toLowerCase();

  return [
    ...(isWritten ? [] : [{
      label: properties.length > 0 ? `${field.label} by name` : `${field.label}: …`,
      detail: `${field.name}:`,
      section: fieldsSection,
      pick: write(`${field.name}:`, true),
    }]),
    ...properties.map((property) => ({
      label: `${field.label} by ${property.label.toLowerCase()}`,
      detail: `${property.name}:`,
      section: fieldsSection,
      pick: write(`${property.name}:`, true),
    })),
    // Only for a field that has suggestions: `year:*` and `translation:*` are no help
    ...(field.suggest && canSearchAny(field.search.documents) ? [{
      label: `Any ${name}`,
      detail: `${field.name}:*`,
      section: fieldsSection,
      pick: write(`${field.name}:* `),
    }] : []),
  ];
}

// The properties of the objects of a field: the fields of that kind for the tab of the objects
function getPropertiesOf(field: FieldDefinition): FieldDefinition[] {
  const ownTab = recordsTabs.find((tab) => field.search[tab]?.by === 'record');
  return ownTab ? fieldRegistry.filter(({ kind, search }) => kind === 'property' && search[ownTab]) : [];
}

function toCountText({ documents, persons, thesaurusOnly }: FoundSuggestion): string | undefined {
  if (thesaurusOnly) {
    return 'thesaurus only';
  }
  const count = (number: number, unit: string) => `${number.toLocaleString('en-US')} ${unit}${number === 1 ? '' : 's'}`;
  const counts = [
    ...(documents !== undefined && (documents > 0 || !persons) ? [count(documents, 'document')] : []),
    ...(persons ? [count(persons, 'person')] : []),
  ];
  return counts.join(' · ') || undefined;
}

/** The key to open a concept or event with, and what it stands for */
export const toOpenKey = (field: string, id: string) => `${field}|${id}`;

export function fromOpenKey(key: string): { field: string; id: string } {
  const separator = key.indexOf('|');
  return { field: key.slice(0, separator), id: key.slice(separator + 1) };
}

// The concept or event right above a suggestion, on its first path
function toParentKey({ field, paths = [] }: FoundSuggestion): string | undefined {
  const parent = paths[0]?.[paths[0].length - 1];
  return parent ? toOpenKey(field, parent.id) : undefined;
}
