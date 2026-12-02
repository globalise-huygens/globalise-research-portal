import type { QueryField } from '@knaw-huc/searchfield';

export type FieldDefinition = QueryField & {
  label: string;
};

// Every field of the query language (glob-portal-infomodel#122, section 1.3): its name, the other
// names it can be written with, its label and its kind. The parser reads the fields from here, so a
// new field needs no change to the grammar. Task 3 adds per field the tabs it applies to and how each
// index searches it.
export const fieldRegistry: readonly FieldDefinition[] = [
  // Objects, and their mentions in the texts
  { name: 'person', label: 'Person', kind: 'object' },
  { name: 'place', label: 'Place', kind: 'object' },
  { name: 'ship', label: 'Ship', kind: 'object' },
  // `Group` is the type of organisations in the autocomplete and the annotations
  { name: 'organisation', aliases: ['organization', 'group'], label: 'Organisation', kind: 'object' },
  { name: 'polity', label: 'Polity', kind: 'object' },
  { name: 'voyage', label: 'Voyage', kind: 'object' },

  // Properties of persons
  { name: 'profession', aliases: ['occupation'], label: 'Occupation', kind: 'property' },
  { name: 'status', label: 'Status', kind: 'property' },
  { name: 'identity', aliases: ['ethnicity'], label: 'Ethno-religious appellation', kind: 'property' },
  { name: 'role', label: 'Role in the text', kind: 'property' },

  // Annotation categories: an event type or one of the event categories of #149
  { name: 'event', label: 'Event', kind: 'category' },

  // Thesaurus concepts
  { name: 'concept', label: 'Concept', kind: 'concept' },

  // Document metadata
  { name: 'title', label: 'Title', kind: 'metadata' },
  { name: 'year', label: 'Year', kind: 'year' },
  { name: 'doctype', aliases: ['documenttype'], label: 'Document type', kind: 'metadata' },
  { name: 'archive', label: 'Archive', kind: 'metadata' },
  { name: 'inventory', label: 'Inventory', kind: 'metadata' },
  { name: 'settlement', label: 'Settlement', kind: 'metadata' },

  // The English translation (#122, section 1.6)
  { name: 'translation', label: 'English translation', kind: 'translation' },

  // Text regions: not searchable for launch, recognised to say so
  { name: 'header', label: 'Header', kind: 'region' },
  { name: 'margin', aliases: ['marginalia'], label: 'Margin', kind: 'region' },
  { name: 'text', aliases: ['main'], label: 'Main text', kind: 'region' },

  // The fields of the earlier query language, so that old links keep working
  { name: 'type', label: 'Annotation type', kind: 'category' },
  { name: 'placeId', label: 'Place id', kind: 'object' },
  { name: 'personId', label: 'Person id', kind: 'object' },
];
