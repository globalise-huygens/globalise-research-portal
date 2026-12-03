/** What the hierarchy file holds of a concept of the thesaurus, by ids without their address */
export type ConceptEntry = {
  // The concepts one level above it; a top concept has none
  broader: string[];
  // The concept schemes that it is in
  schemes: string[];
};

/** A concept scheme: its label, and the concepts at its top */
export type SchemeEntry = {
  label: string;
  top: string[];
};

/**
 * The hierarchy of the thesaurus, read from its records (hierarchy/build/cli.ts). The search
 * indexes hold a concept without the concepts above it; this file is what the facets make their
 * trees from.
 */
export type ConceptHierarchyFile = {
  // The day it was read, and where from
  generated: string;
  source: string;
  schemes: Record<string, SchemeEntry>;
  concepts: Record<string, ConceptEntry>;
};

type Reference = { id?: string };
type LanguageLabel = { '@language'?: string; '@value'?: string };

/** A record of the thesaurus as its address gives it, as far as the hierarchy needs it */
export type ThesaurusRecord = {
  type?: string;
  _label?: string;
  prefLabel?: LanguageLabel[];
  broader?: Reference[];
  inScheme?: Reference[];
  topConceptOf?: Reference[];
  hasTopConcept?: Reference[];
};

/** The id of a record of the thesaurus without its address: the part after `thesaurus:` */
export function toThesaurusId(address: string): string {
  return address.slice(address.lastIndexOf(':') + 1);
}

const toIds = (references: Reference[] = []) => [...new Set(references.flatMap(({ id }) => (id ? [toThesaurusId(id)] : [])))];

/** A concept of the hierarchy file, from its record. A top concept is in the scheme it is the top of */
export function toConceptEntry(record: ThesaurusRecord): ConceptEntry {
  return { broader: toIds(record.broader), schemes: toIds([...(record.inScheme ?? []), ...(record.topConceptOf ?? [])]) };
}

/** A concept scheme of the hierarchy file, from its record: its English label, or else its Dutch one */
export function toSchemeEntry(record: ThesaurusRecord): SchemeEntry {
  const labels = record.prefLabel ?? [];
  const label = ['en', 'nl'].map((language) => labels.find((found) => found['@language'] === language)?.['@value']).find(Boolean);
  return { label: label ?? labels[0]?.['@value'] ?? record._label ?? '', top: toIds(record.hasTopConcept) };
}
