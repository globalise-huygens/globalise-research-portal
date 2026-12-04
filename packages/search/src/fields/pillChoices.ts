import { parseObjectCardSplat, thesaurusBase } from '@globalise/common/uri';
import type { EntityToken } from '@knaw-huc/searchfield';
import { toRecordId } from '../indices/pills';
import { toFieldText, toPill } from '../suggestions/pillText';
import { findField, toFieldName, type FieldDefinition } from './fieldRegistry';

/** A way to search what a pill stands for: how the card of the pill names it, and the query text */
export type PillChoice = {
  label: string;
  explanation: string;
  text: string;
};

/**
 * What the card of a pill says and offers (glob-portal-infomodel#122, section 2.1): the kind of
 * thing it is, the record it refers to, and the two ways to search it.
 */
export type PillChoices = {
  // "Person"; for a pill of a field that the search does not know, its type as it is written
  typeLabel: string;
  // The address of the record or concept that the pill refers to, when it is one
  recordUri?: string;
  // The record or concept itself: the pill
  specific: PillChoice;
  // Everything of its kind with the label of the pill in its name: `person:"Hendrick Swaardecroon"`.
  // Not for a field that the search does not know, or whose value is no name (a year, a
  // translation), and not for a pill that is itself the value of a field
  any?: PillChoice;
};

/** How a search for everything of a field with a text in its name is called: in the suggestions, and in the card of a pill */
export function toNameContainsLabel(field: FieldDefinition, text: string): string {
  return `Any ${field.label.toLowerCase()} whose name contains “${text}”`;
}

export function toPillChoices({ type, id, label }: EntityToken, { isValue = false } = {}): PillChoices {
  const name = toFieldName(type);
  const field = name ? findField(name) : undefined;
  const text = toPill(type, id, label);
  if (!field) {
    return { typeLabel: type, specific: { label: 'This record', explanation: 'Only what was picked.', text } };
  }

  const noun = field.label.toLowerCase();
  return {
    typeLabel: field.label,
    recordUri: toRecordUri(field, id),
    specific: { label: `This ${noun}`, explanation: explainSpecific(field), text },
    ...(takesName(field) && !isValue && {
      any: {
        label: toNameContainsLabel(field, label),
        explanation: `Every ${noun} with these words in the name, not only this one.`,
        text: toFieldText(field.name, label),
      },
    }),
  };
}

// Whether the value of a field can be the label of a pill as text. The fields of the earlier query
// language take an id
function takesName({ kind, earlier }: FieldDefinition): boolean {
  return !earlier && kind !== 'year' && kind !== 'translation';
}

// The address of what was picked from the records or the thesaurus. A value of another kind, such
// as a part of the archive, has no record
function toRecordUri(field: FieldDefinition, id: string): string | undefined {
  const { documentId, localId } = toRecordId(id);
  switch (field.suggest?.from) {
    case 'records':
      return parseObjectCardSplat(documentId) ?? undefined;
    case 'concepts':
      // The id of a concept is written with `thesaurus:` (the suggestions) or without (the filters)
      return `${thesaurusBase}${localId}`;
    default:
      return undefined;
  }
}

/**
 * A text in the place of a pill, with a space where it would run into what is next to the pill.
 * A pill is a term by itself, also right behind a word; a text there would be part of the word.
 * `before` and `after` are the query on both sides.
 */
export function toSeparateTerm(text: string, before: string, after: string): string {
  const lead = /[^\s(]$/.test(before) ? ' ' : '';
  // A boost or a closing bracket still belongs to the term
  const trail = /^[^\s)^~]/.test(after) ? ' ' : '';
  return `${lead}${text}${trail}`;
}

/** Whether a pill is the value of a field, as in `title:@{…}`: there a field with a value can't be written */
export function isValueOfField(before: string): boolean {
  return before.endsWith(':');
}

function explainSpecific(field: FieldDefinition): string {
  switch (field.suggest?.from) {
    case 'records':
      return 'Only this record, however it is written in a text.';
    case 'concepts':
      return 'This concept, and every concept below it.';
    default:
      return 'Only what was picked.';
  }
}
