import { parseObjectCardSplat } from '@globalise/common/uri';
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
  // Not for a field that the search does not know, or whose value is no name: a year, a translation
  any?: PillChoice;
};

/** How a search for everything of a field with a text in its name is called: in the suggestions, and in the card of a pill */
export function toNameContainsLabel(field: FieldDefinition, text: string): string {
  return `Any ${field.label.toLowerCase()} whose name contains “${text}”`;
}

export function toPillChoices({ type, id, label }: EntityToken): PillChoices {
  const name = toFieldName(type);
  const field = name ? findField(name) : undefined;
  const text = toPill(type, id, label);
  if (!field || !takesName(field)) {
    return { typeLabel: field?.label ?? type, specific: { label: 'This record', explanation: 'Only what was picked.', text } };
  }

  const noun = field.label.toLowerCase();
  return {
    typeLabel: field.label,
    recordUri: toRecordUri(field, id),
    specific: { label: `This ${noun}`, explanation: explainSpecific(field), text },
    any: {
      label: toNameContainsLabel(field, label),
      explanation: `Every ${noun} with these words in the name, not only this one.`,
      text: toFieldText(field.name, label),
    },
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
  const hasRecords = field.suggest?.from === 'records' || field.suggest?.from === 'concepts';
  return hasRecords ? parseObjectCardSplat(toRecordId(id).documentId) ?? undefined : undefined;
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
