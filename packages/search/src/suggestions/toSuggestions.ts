import type { Suggestion, Suggestions, Typing } from '@knaw-huc/searchfield';
import { type FieldDefinition, fieldRegistry, findField, getAnnotationFields } from '../fields/fieldRegistry';
import { recordsTabs } from '../fields/tabs';
import { canSearchAny } from '../indices/pills';
import { toFieldText } from './pillText';
import { minimumLength } from './suggestionTypes';
import type { FoundSuggestion, Hierarchy, SuggestRequest, SuggestResponse } from './suggestionTypes';

// A concept can sit in many places; more than this does not fit under its name
const maxPaths = 2;

const fieldsSection = 'Search fields';

/** What to ask the server for what is typed; undefined when there is nothing to look up */
export function toSuggestRequest(typing: Typing): SuggestRequest | undefined {
  const text = typing.text.trim();
  switch (typing.kind) {
    case 'value':
      return text.length >= minimumLength || text === '' ? { text, field: typing.field } : undefined;
    case 'words':
      return text.length >= minimumLength ? { text } : undefined;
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
      label: !text.includes(' ') && field.suggest?.from === 'records'
        ? `Any ${field.label.toLowerCase()} whose name contains “${text}”`
        : 'Search as typed',
      detail: `${field.name}:${text}`,
      pick: { do: 'search' },
    }
    : { label: `Type a value for “${field.name}:”`, detail: 'or pick one', pick: { do: 'search' } };

  const options: Suggestion[] = [
    asTyped,
    ...(text ? [] : toFieldOptions(field, { isWritten: true })),
    ...(response?.groups ?? []).flatMap(({ suggestions }) => suggestions.map((suggestion) => ({ ...toOption(suggestion), section }))),
    ...(hierarchy ? toRelatedOptions(hierarchy) : []),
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
 * The list for a concept or event that was opened: the concepts above it, itself, and the concepts
 * below it. ← goes to what is above it, or back to the list for what is typed.
 */
export function toOpenedSuggestions(hierarchy?: Hierarchy): Suggestions {
  if (!hierarchy) {
    return { options: [] };
  }
  const { of, broader, narrower } = hierarchy;
  const parent = toParentKey(of) ?? '';
  return {
    options: [
      ...broader.map((suggestion) => ({ ...toOption(suggestion), label: `↑ ${suggestion.label}`, section: `Above “${of.label}”` })),
      { ...toOption(of), label: narrower.length > 0 ? `All of “${of.label}”` : of.label, section: `“${of.label}”`, opens: undefined },
      ...narrower.map((suggestion) => ({ ...toOption(suggestion), label: `↓ ${suggestion.label}`, section: `Below “${of.label}”` })),
    ].map((option) => ({ ...option, parent })),
  };
}

// The concepts above and below the best match, to search a whole group or a part of it instead
function toRelatedOptions({ of, broader, narrower }: Hierarchy): Suggestion[] {
  return [
    ...broader.map((suggestion) => ({ ...toOption(suggestion), label: `↑ ${suggestion.label}`, section: `Broader than “${of.label}”` })),
    ...narrower.map((suggestion) => ({ ...toOption(suggestion), label: `↓ ${suggestion.label}`, section: `Narrower than “${of.label}”` })),
  ];
}

function toOption(suggestion: FoundSuggestion, { namesField = false } = {}): Suggestion {
  const { field, id, label, value, also, paths = [], hasNarrower, isState } = suggestion;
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
    label: `Any ${field.label.toLowerCase()} whose name contains “${text}”`,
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
