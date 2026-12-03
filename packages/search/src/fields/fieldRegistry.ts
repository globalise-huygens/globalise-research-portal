import type { EntityType } from '@globalise/design';
import type { QueryField } from '@knaw-huc/searchfield';

/** The result tabs of the search (task 6). Only Documents exists until then */
export type Tab = 'documents' | 'persons' | 'places' | 'ships' | 'organisations' | 'polities' | 'concepts';

/** The reference indexes with the records of persons, places, ships, organisations and polities */
export type RecordIndex = 'person-objects' | 'place-objects' | 'ship-objects' | 'organization-objects' | 'polity-objects';

/** A field with the paths of concept ids from broad to narrow, as `a|b|c` */
export type ConceptPaths = {
  index: 'documents' | 'persons';
  field: string;
};

/**
 * How the Documents index searches a field. The annotations of the text are in `annotatedText`,
 * at the positions of their words: `type:Place`, `placeId:GLOB2_894`, `personId:<concept id>`.
 */
export type DocumentsSearch =
  // The value as words inside an annotation of this type. A picked record is found by its id in the
  // text when the annotations hold one (`idToken`), and otherwise by every spelling of its record
  | { by: 'annotation'; annotationType: string; idToken?: string; records?: RecordIndex }
  // Every spelling of the records with this name, inside an annotation of this type. For records
  // that are not annotated themselves
  | { by: 'names'; annotationType: string; records: RecordIndex; notice: (name: string) => string }
  // A thesaurus concept and its narrower concepts: by the paths of concept ids of the document
  // (`paths`), and by the concept ids in the text (`token`), which only hold the concept itself, so
  // the narrower concepts are looked up in `narrower`
  // "Any …" of such a field (`profession:*`) is every annotation of `anyAnnotationType`
  | {
    by: 'concept'; paths?: readonly string[]; token?: string; narrower?: readonly ConceptPaths[];
    anyAnnotationType?: string;
  }
  // An event type or category: the annotation types of fields/annotationTypes.ts
  | { by: 'event' }
  // The words of the value in a text field of the document
  | { by: 'text'; field: string }
  // The value as it is in a field, regardless of case; `contains` for a value that is part of the field
  | { by: 'keyword'; field: string; match: 'exact' | 'contains' }
  // Documents whose dates overlap the years
  | { by: 'years'; start: string; end: string }
  // The English translation. `available` goes to true when the index has the field
  | { by: 'translation'; field: string; available: boolean }
  // The earlier query language: `type:place`, and `placeId:GLOB2_894`
  | { by: 'annotationType' }
  | { by: 'token'; key: string };

/**
 * Where the suggestions for the value of a field come from, while it is typed in the search bar.
 * A field without one has no suggestions.
 */
export type FieldSuggestions = {
  // The heading of the suggestions of this field: "Persons"
  heading: string;
} & (
  // The records of a reference index, by their names
  | { from: 'records'; index: RecordIndex }
  // Thesaurus concepts. `paths` are the fields where the concepts of this field sit, with their
  // broader concepts: they give the hierarchy, and for the persons index the number of persons
  | { from: 'concepts'; paths: readonly ConceptPaths[] }
  // The event types and categories of fields/annotationTypes.ts
  | { from: 'events' }
  // The titles of the documents
  | { from: 'titles' }
  // The values of a field of the documents
  | { from: 'values'; field: string }
);

export type FieldDefinition = QueryField & {
  label: string;
  // The entity type whose icon and colour a pill of the field has; a field without one is not shown as a pill
  shownAs?: EntityType;
  // The tabs whose results the field can narrow
  tabs: readonly Tab[];
  suggest?: FieldSuggestions;
  search: {
    documents: DocumentsSearch;
  };
};

const occupationsOfDocuments: ConceptPaths = { index: 'documents', field: 'professionIdPaths.tree' };
const occupationsOfPersons: ConceptPaths = { index: 'persons', field: 'occupationIdPaths.tree' };
const typesOfDocuments: ConceptPaths = { index: 'documents', field: 'documentTypeIdPaths.tree' };
const statusesOfPersons: ConceptPaths = { index: 'persons', field: 'statusIdPaths.tree' };
const identitiesOfPersons: ConceptPaths = { index: 'persons', field: 'identityIdPaths.tree' };

/**
 * Every field of the query language (glob-portal-infomodel#122, section 1.3): its name, the other
 * names it can be written with, its label and kind, the tabs it applies to, and how the Documents
 * index searches it. The parser, the compiler and the messages read the fields from here, so a new
 * field, or a field of the index that appears or changes, is a change in this file only.
 */
export const fieldRegistry: readonly FieldDefinition[] = [
  // Objects, and their mentions in the texts
  {
    name: 'person', label: 'Person', kind: 'object', shownAs: 'person', tabs: ['documents', 'persons'],
    search: { documents: { by: 'annotation', annotationType: 'Person', records: 'person-objects' } },
    suggest: { heading: 'Persons', from: 'records', index: 'person-objects' },
  },
  {
    name: 'place', label: 'Place', kind: 'object', shownAs: 'place', tabs: ['documents', 'places'],
    search: { documents: { by: 'annotation', annotationType: 'Place', idToken: 'placeId', records: 'place-objects' } },
    suggest: { heading: 'Places', from: 'records', index: 'place-objects' },
  },
  {
    // The index has one annotation type for ships and other objects that people made
    name: 'ship', label: 'Ship', kind: 'object', shownAs: 'ship', tabs: ['documents', 'ships'],
    search: { documents: { by: 'annotation', annotationType: 'HumanMadeObject', records: 'ship-objects' } },
    suggest: { heading: 'Ships', from: 'records', index: 'ship-objects' },
  },
  {
    // `Group` is the type of organisations in the autocomplete and the annotations
    name: 'organisation', aliases: ['organization', 'group'], label: 'Organisation', kind: 'object',
    shownAs: 'organisation', tabs: ['documents', 'organisations'],
    search: { documents: { by: 'annotation', annotationType: 'Group', records: 'organization-objects' } },
    suggest: { heading: 'Organisations', from: 'records', index: 'organization-objects' },
  },
  {
    name: 'polity', label: 'Polity', kind: 'object', shownAs: 'polity', tabs: ['documents', 'polities', 'places'],
    search: {
      documents: {
        by: 'names', annotationType: 'Place', records: 'polity-objects',
        notice: (name) => `Polities aren’t tagged in the text; showing place mentions matching the names of ${name}.`,
      },
    },
    suggest: { heading: 'Polities', from: 'records', index: 'polity-objects' },
  },
  {
    name: 'voyage', label: 'Voyage', kind: 'object', shownAs: 'ship', tabs: ['documents'],
    search: { documents: { by: 'annotation', annotationType: 'Voyage' } },
  },

  // Properties of persons
  {
    name: 'profession', aliases: ['occupation'], label: 'Occupation', kind: 'property', shownAs: 'concept',
    tabs: ['documents', 'persons', 'concepts'],
    search: {
      documents: {
        by: 'concept', paths: ['professionIdPaths'], token: 'personId', narrower: [occupationsOfDocuments],
        anyAnnotationType: 'Person',
      },
    },
    suggest: { heading: 'Occupations', from: 'concepts', paths: [occupationsOfDocuments, occupationsOfPersons] },
  },
  {
    name: 'status', label: 'Status', kind: 'property', shownAs: 'concept', tabs: ['documents', 'persons', 'concepts'],
    search: {
      documents: { by: 'concept', token: 'personId', narrower: [statusesOfPersons], anyAnnotationType: 'Person' },
    },
    suggest: { heading: 'Statuses', from: 'concepts', paths: [statusesOfPersons] },
  },
  {
    name: 'identity', aliases: ['ethnicity'], label: 'Ethno-religious appellation', kind: 'property', shownAs: 'concept',
    tabs: ['documents', 'persons', 'concepts'],
    search: {
      documents: { by: 'concept', token: 'personId', narrower: [identitiesOfPersons], anyAnnotationType: 'Person' },
    },
    suggest: { heading: 'Ethno-religious appellations', from: 'concepts', paths: [identitiesOfPersons] },
  },
  {
    name: 'role', label: 'Role in the text', kind: 'property', shownAs: 'person', tabs: ['documents'],
    search: { documents: { by: 'annotation', annotationType: 'Person' } },
  },

  // Annotation categories: an event type or one of the event categories of #149
  {
    name: 'event', label: 'Event', kind: 'category', shownAs: 'event', tabs: ['documents'],
    search: { documents: { by: 'event' } },
    suggest: { heading: 'Events', from: 'events' },
  },

  // Thesaurus concepts
  {
    name: 'concept', label: 'Concept', kind: 'concept', shownAs: 'concept', tabs: ['documents', 'persons', 'concepts'],
    search: {
      documents: {
        by: 'concept', paths: ['professionIdPaths', 'documentTypeIdPaths'], token: 'personId',
        narrower: [occupationsOfDocuments, statusesOfPersons, identitiesOfPersons],
      },
    },
    suggest: {
      heading: 'Concepts',
      from: 'concepts',
      paths: [occupationsOfDocuments, occupationsOfPersons, statusesOfPersons, identitiesOfPersons, typesOfDocuments],
    },
  },

  // Document metadata
  {
    name: 'title', label: 'Title', kind: 'metadata',
    tabs: ['documents', 'persons', 'places', 'ships', 'organisations', 'polities', 'concepts'],
    search: { documents: { by: 'text', field: 'title' } },
    suggest: { heading: 'Document titles', from: 'titles' },
  },
  {
    name: 'year', label: 'Year', kind: 'year', tabs: ['documents'],
    search: { documents: { by: 'years', start: 'startDate', end: 'endDate' } },
  },
  {
    name: 'doctype', aliases: ['documenttype'], label: 'Document type', kind: 'metadata', shownAs: 'concept',
    tabs: ['documents', 'concepts'],
    search: { documents: { by: 'concept', paths: ['documentTypeIdPaths'] } },
    suggest: { heading: 'Document types', from: 'concepts', paths: [typesOfDocuments] },
  },
  {
    name: 'archive', label: 'Archive', kind: 'metadata', tabs: ['documents'],
    search: { documents: { by: 'keyword', field: 'archiveDescription', match: 'contains' } },
  },
  {
    // `inventoryNumber:` is the name of the Elasticsearch field, which the earlier query language used
    name: 'inventory', aliases: ['inventoryNumber'], label: 'Inventory', kind: 'metadata', tabs: ['documents'],
    search: { documents: { by: 'keyword', field: 'inventoryNumber', match: 'exact' } },
  },
  {
    name: 'settlement', label: 'Settlement', kind: 'metadata', tabs: ['documents'],
    search: { documents: { by: 'keyword', field: 'settlement', match: 'exact' } },
    suggest: { heading: 'Settlements', from: 'values', field: 'settlement' },
  },

  // The English translation (#122, section 1.6). The index has no field for it yet (2 December 2026):
  // `translation` is the name this code assumes. When the field is there, give it its name and set
  // `available` to true
  {
    name: 'translation', label: 'English translation', kind: 'translation', tabs: ['documents'],
    search: { documents: { by: 'translation', field: 'translation', available: false } },
  },

  // The fields of the earlier query language, so that old links keep working
  {
    name: 'type', label: 'Annotation type', kind: 'category', tabs: ['documents'],
    search: { documents: { by: 'annotationType' } },
  },
  {
    name: 'placeId', label: 'Place id', kind: 'object', shownAs: 'place', tabs: ['documents'],
    search: { documents: { by: 'token', key: 'placeId' } },
  },
  {
    name: 'personId', label: 'Person id', kind: 'object', shownAs: 'person', tabs: ['documents'],
    search: { documents: { by: 'token', key: 'personId' } },
  },
];

const fieldsByName = new Map(fieldRegistry.map((field) => [field.name, field]));

/** The field with this name, as the parser writes it in the query tree: by its name, not an alias */
export function findField(name: string): FieldDefinition | undefined {
  return fieldsByName.get(name);
}

/** The name of the field with this name or alias, regardless of case: `inventoryNumber` is `inventory` */
export function toFieldName(nameOrAlias: string): string | undefined {
  const wanted = nameOrAlias.toLowerCase();
  return fieldRegistry
    .find(({ name, aliases = [] }) => [name, ...aliases].some((known) => known.toLowerCase() === wanted))
    ?.name;
}
