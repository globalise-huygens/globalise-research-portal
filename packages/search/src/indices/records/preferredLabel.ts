import { findMatchingName } from '../../suggestions/matchScore';

export type NamedRecord = {
  label?: string;
  // Every name and spelling of the record
  title?: string[];
};

/**
 * The preferred label of a record. The index has it in `label`, except for persons: there it is
 * "Person Identified by Person_26454". For those the name that matches the text stands in, or the
 * first name: the same fallback as the prototype had (DECISIONS.md, task 5).
 */
export function toPreferredLabel({ label, title = [] }: NamedRecord, text = ''): string | undefined {
  return label && !isPlaceholder(label) ? label : findMatchingName(title, text) ?? title[0];
}

const isPlaceholder = (label: string) => /^\w+ Identified by /.test(label);
