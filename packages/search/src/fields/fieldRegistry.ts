import type { EntityType } from '@globalise/design';
import type { QueryField } from '@knaw-huc/searchfield';
import { findLanguageCodes, toLanguageCode } from './languages';
import { documentsIndex, type RecordsTab, type Tab } from './tabs';

/** The reference indexes with the records of persons, places, ships, organisations and polities */
export type RecordIndex = 'person-objects' | 'place-objects' | 'ship-objects' | 'organization-objects' | 'polity-objects';

/**
 * A field with the ways to concepts, from broad to narrow, as `a|b|c` (hierarchy/paths.ts). The
 * documents name a concept by its id alone, the records with `thesaurus:` before it
 */
export type ConceptPaths = {
  index: typeof documentsIndex | 'person-objects';
  field: string;
};

/**
 * How the Documents index searches a field. The annotations of the text are in `annotatedText`,
 * as tokens at each of their words: `ner:Place`, `event:Payment` (`toAnnotationToken`),
 * `placeId:GLOB2_894`, `personId:<concept id>`.
 */
export type DocumentsSearch =
  // The value as words inside an annotation of this type. A picked record is found by its id in the
  // text when the annotations hold one (`idToken`), and otherwise by every spelling of its record.
  // `idInType`: annotations of other types hold that id too, so it is looked for in this type only
  | { by: 'annotation'; annotationType: string; idToken?: string; idInType?: true; records?: RecordIndex }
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
  // The value as it is in a field, regardless of case; `contains` for a value that is part of the field.
  // A picked value is found by its id in the field `picked`. `toValue`: what the field holds for a
  // value as it is written, where that is not the same: the code of a language for its name; and
  // `toValues`: the values that it holds for a wildcard pattern over what is written.
  // `separator`: the field joins several values with this between them (`Batavia,Surat`), and a
  // value is found as any of them
  | {
    by: 'keyword'; field: string; match: 'exact' | 'contains'; picked?: string; toValue?: (written: string) => string;
    toValues?: (pattern: string) => string[]; separator?: string;
  }
  // Documents whose dates overlap the years
  | { by: 'years'; start: string; end: string }
  // The words of the value in the English translation of the document, which has no annotations
  | { by: 'translation'; field: string }
  // The earlier query language: `type:place`, and `placeId:GLOB2_894`
  | { by: 'annotationType' }
  | { by: 'token'; key: string };

/**
 * How a tab with records (persons, places, ships, …) searches a field. Plain words are searched in
 * the names of the records of the tab.
 */
export type RecordsSearch =
  // The records of the tab itself: the value in their names, and a picked record by its id. With
  // `within`, a picked record is also the records that have it in the ways of `paths`: a place
  // with the places within it, as it is on every other tab
  | { by: 'record'; within?: { records: RecordIndex; paths: readonly string[] } }
  // The value in the names of the records, as plain words are: `title:`
  | { by: 'name' }
  // The records with a name of the records of another index: the places with a name of a polity.
  // With `field`: the records that have such a name as a whole value in that field
  | { by: 'names'; records: RecordIndex; field?: string }
  // The records that name a record of another index: the ships with a place, or with an owner. A
  // value is a name of such records; a picked record is the record itself. `fields` hold the id of
  // the record as a whole value. `paths` hold the way to it (hierarchy/paths.ts): they also find
  // what names a record below it, the persons of the places within a place
  | { by: 'link'; records: RecordIndex; fields?: readonly string[]; paths?: readonly string[] }
  // The records with the concept or a narrower one in one of these fields, which hold the ways to
  // their concepts
  | { by: 'concept'; paths: readonly string[] }
  // On the Concepts tab: the concept itself with its narrower concepts, by the ways to it in `path`
  | { by: 'conceptRecord'; path: string }
  // The records whose dates overlap the years
  | { by: 'years'; start: string; end: string }
  // The value as a whole value of a field of the records, whatever its capitals: the country of a
  // place. With `labelled` the field holds the ids of records of the thesaurus that are no
  // concepts (a scheme, a collection): a picked value is such an id, and a typed one is looked
  // up in their labels
  | { by: 'value'; field: string; labelled?: true };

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
  // The values of a field of the documents; with `separator`, the parts of its joined values
  | { from: 'values'; field: string; separator?: string }
);

export type FieldDefinition = QueryField & {
  label: string;
  // What the field finds, in a line, and a query to try: what the + menu of the search bar says
  explanation: string;
  example?: string;
  // A field of the earlier query language, kept so that old links work. It is not in the menu
  earlier?: true;
  // The field of the thing that this field belongs to, for a field that is no thing by itself: a
  // property of persons, the voyages of ships. The + menu lists it with that thing
  partOf?: string;
  // The entity type whose icon and colour a pill of the field has; a field without one is not shown as a pill
  shownAs?: EntityType;
  suggest?: FieldSuggestions;
  // How each tab searches the field. A tab that is not here can't search it: a query with the
  // field has no results there, and the tab says so (indices/whyNotSearched.ts). That can be the
  // documents too: the country of a place is in no text
  search: { documents?: DocumentsSearch } & Partial<Record<RecordsTab, RecordsSearch>>;
};

/**
 * What the index writes between the settlements of a document that was sent from more than one:
 * `Batavia,Surat` (733 documents, in 132 combinations of the 35 settlements)
 */
export const settlementSeparator = ',';

const occupationsOfDocuments: ConceptPaths = { index: documentsIndex, field: 'professionIdPaths.tree' };
const occupationsOfPersons: ConceptPaths = { index: 'person-objects', field: 'personOccupation.tree' };
const typesOfDocuments: ConceptPaths = { index: documentsIndex, field: 'documentTypeIdPaths.tree' };
const statusesOfPersons: ConceptPaths = { index: 'person-objects', field: 'personStatus.tree' };
const identitiesOfPersons: ConceptPaths = { index: 'person-objects', field: 'personIdentity.tree' };

// What has dates that overlap the years. Every index holds the dates of a document or record in
// the same two fields
const overlappingYears = { by: 'years', start: 'dateBegin', end: 'dateEnd' } as const;
const recordName: RecordsSearch = { by: 'name' };
const ownRecord: RecordsSearch = { by: 'record' };
// The records of every object type but the places and the concepts name the places they have to do
// with, by the way to each: a place is also the places within it
const recordPlace: RecordsSearch = { by: 'link', records: 'place-objects', paths: ['place.tree'] };
// A concept is found by the ways to it, with every concept below it
const conceptItself: RecordsSearch = { by: 'conceptRecord', path: 'conceptPath.tree' };

/**
 * Every field of the query language (glob-portal-infomodel#122, section 1.3): its name, the other
 * names it can be written with, its label and kind, and how each tab searches it. The parser, the
 * compilers and the messages read the fields from here, so a new field, or a field of an index
 * that appears or changes, is a change in this file only.
 */
export const fieldRegistry: readonly FieldDefinition[] = [
  // Objects, and their mentions in the texts
  {
    name: 'person', label: 'Person', kind: 'object', shownAs: 'person',
    explanation: 'A person mentioned in the text. Pick a suggestion for one person in every spelling of the record; without picking, the words inside a tagged person.',
    example: 'person:adriaan',
    search: {
      documents: { by: 'annotation', annotationType: 'Person', records: 'person-objects' },
      persons: ownRecord,
      // The ships that the person owned, and the polities that the person ruled
      ships: { by: 'link', records: 'person-objects', fields: ['shipOwner'] },
      polities: { by: 'link', records: 'person-objects', fields: ['polityRuler'] },
    },
    suggest: { heading: 'Persons', from: 'records', index: 'person-objects' },
  },
  // The properties of persons, after the persons: the + menu lists the fields in this order
  {
    name: 'profession', aliases: ['occupation'], label: 'Occupation', kind: 'property', shownAs: 'concept', partOf: 'person',
    explanation: 'An occupation of a person. Pick a suggestion for the occupation or a whole group of them: narrower occupations are included.',
    example: 'profession:koopman',
    search: {
      // The index of 9 December 2026 has no ways to the occupations of a document
      // (`professionIdPaths` is empty), so the occupations below one are read from the persons
      // too, as those of a status are. The field is asked as before, for an index that fills it
      documents: {
        by: 'concept', paths: ['professionIdPaths'], token: 'personId',
        narrower: [occupationsOfDocuments, occupationsOfPersons], anyAnnotationType: 'Person',
      },
      persons: { by: 'concept', paths: ['personOccupation.tree'] },
      concepts: conceptItself,
    },
    suggest: { heading: 'Occupations', from: 'concepts', paths: [occupationsOfDocuments, occupationsOfPersons] },
  },
  {
    name: 'status', label: 'Status', kind: 'property', shownAs: 'concept', partOf: 'person',
    explanation: 'A status of a person, such as weduwe or gevangene. Narrower statuses are included.',
    example: 'status:weduwe',
    search: {
      documents: { by: 'concept', token: 'personId', narrower: [statusesOfPersons], anyAnnotationType: 'Person' },
      // Every occupation of a person is also in the statuses of the index
      persons: { by: 'concept', paths: ['personStatus.tree'] },
      concepts: conceptItself,
    },
    suggest: { heading: 'Statuses', from: 'concepts', paths: [statusesOfPersons] },
  },
  {
    name: 'identity', aliases: ['ethnicity'], label: 'Ethno-religious appellation', kind: 'property', shownAs: 'concept',
    partOf: 'person',
    explanation: 'The ethno-religious appellation of a person: how the Company labelled an ethnic or religious group, such as Chinees or Moor. These are the terms of the Company, not how people saw themselves.',
    example: 'identity:Chinees',
    search: {
      documents: { by: 'concept', token: 'personId', narrower: [identitiesOfPersons], anyAnnotationType: 'Person' },
      persons: { by: 'concept', paths: ['personIdentity.tree'] },
      concepts: conceptItself,
    },
    suggest: { heading: 'Ethno-religious appellations', from: 'concepts', paths: [identitiesOfPersons] },
  },
  {
    name: 'role', label: 'Role in the text', kind: 'property', shownAs: 'person', partOf: 'person',
    explanation: 'The role of a person in the text: the words inside a tagged person, such as koopman.',
    example: 'role:koopman',
    search: { documents: { by: 'annotation', annotationType: 'Person' } },
  },

  {
    name: 'place', label: 'Place', kind: 'object', shownAs: 'place',
    explanation: 'A place mentioned in the text. Pick a suggestion for one place in all its spellings; without picking, the words inside a tagged place.',
    example: 'place:Batavia',
    search: {
      documents: { by: 'annotation', annotationType: 'Place', idToken: 'placeId', records: 'place-objects' },
      // The place and the places within it: what `place:` is on the other tabs, and what a row
      // of the filter "Place" of this tab counts
      places: { by: 'record', within: { records: 'place-objects', paths: ['place.tree'] } },
      persons: recordPlace,
      // The places of a ship include those of its voyages
      ships: { by: 'link', records: 'place-objects', paths: ['place.tree', 'shipDeparture.tree', 'shipArrival.tree'] },
      organisations: recordPlace,
      polities: recordPlace,
      conversions: recordPlace,
    },
    suggest: { heading: 'Places', from: 'records', index: 'place-objects' },
  },
  {
    // A word that is derived from the name of a place: a people, a language, where goods come from.
    // The index has these as an annotation type of their own, with the id of the place. What kind
    // of thing the word is about (a person, cloth, a ship) is not in the index
    name: 'origin', label: 'Origin', kind: 'object', shownAs: 'place', partOf: 'place',
    explanation: 'A word that is named after a place, such as Javaan, Chinees or Bengaals: mostly people, also goods and ships. Pick a place for every such word of that place.',
    example: 'origin:javaan',
    search: {
      documents: { by: 'annotation', annotationType: 'PersistentItem', idToken: 'placeId', idInType: true, records: 'place-objects' },
    },
    suggest: { heading: 'Named after a place', from: 'records', index: 'place-objects' },
  },
  {
    // The index of the places has the name of the country of today that a place is in. No text
    // is tagged with it, and the other records name places, not countries
    name: 'country', label: 'Country', kind: 'metadata', partOf: 'place',
    explanation: 'The country of today that a place is in, by its English name. Only the places are searched by it.',
    example: 'country:Indonesia',
    search: { places: { by: 'value', field: 'placeCountry' } },
  },
  {
    // The index has one annotation type for ships and other objects that people made
    name: 'ship', label: 'Ship', kind: 'object', shownAs: 'ship',
    explanation: 'A ship mentioned in the text, or another object that people made. Pick a suggestion for one ship by every name of its record.',
    example: 'ship:mijdrecht',
    search: {
      documents: { by: 'annotation', annotationType: 'HumanMadeObject', records: 'ship-objects' },
      ships: ownRecord,
    },
    suggest: { heading: 'Ships', from: 'records', index: 'ship-objects' },
  },
  {
    // `Group` is the type of organisations in the autocomplete and the annotations
    name: 'organisation', aliases: ['organization', 'group'], label: 'Organisation', kind: 'object',
    shownAs: 'organisation',
    explanation: 'An organisation mentioned in the text, such as a trading company. Pick a suggestion for one organisation by every name of its record.',
    example: 'organisation:compagnie',
    search: {
      documents: { by: 'annotation', annotationType: 'Group', records: 'organization-objects' },
      organisations: ownRecord,
      // The ships that the organisation owned
      ships: { by: 'link', records: 'organization-objects', fields: ['shipOwner'] },
    },
    suggest: { heading: 'Organisations', from: 'records', index: 'organization-objects' },
  },
  {
    // In the documents a polity is searched by the places that are named after it: it is listed with the places
    name: 'polity', label: 'Polity', kind: 'object', shownAs: 'polity', partOf: 'place',
    explanation: 'A polity, by its names and those of its dynasties and rulers. Polities aren’t tagged in the text: in the documents this finds place mentions with a name of the polity.',
    example: 'polity:Siam',
    search: {
      documents: {
        by: 'names', annotationType: 'Place', records: 'polity-objects',
        notice: (name) => `Polities aren’t tagged in the text; showing place mentions matching the names of ${name}.`,
      },
      polities: ownRecord,
      // The places with a name of the polity, as in the documents
      places: { by: 'names', records: 'polity-objects' },
      // The persons who ruled the polity or were its subjects: their records name it by a name,
      // which the index has as a way of one level
      persons: { by: 'names', records: 'polity-objects', field: 'personPolity.tree' },
    },
    suggest: { heading: 'Polities', from: 'records', index: 'polity-objects' },
  },
  {
    name: 'voyage', label: 'Voyage', kind: 'object', shownAs: 'ship', partOf: 'ship',
    explanation: 'A voyage mentioned in the text: the words inside a tagged voyage.',
    example: 'voyage:retour',
    search: { documents: { by: 'annotation', annotationType: 'Voyage' } },
  },

  // Annotation categories: an event type or one of the event categories of the event ontology
  {
    name: 'event', label: 'Event', kind: 'category', shownAs: 'event',
    explanation: 'An event tagged in the text: a type or a category. A dynamic event changes a situation (a payment); a static event is a situation that holds (a possession).',
    example: 'event:Payment',
    search: { documents: { by: 'event' } },
    suggest: { heading: 'Events', from: 'events' },
  },

  // Thesaurus concepts
  {
    name: 'concept', label: 'Concept', kind: 'concept', shownAs: 'concept',
    explanation: 'A concept of the thesaurus, wherever the data uses it. Narrower concepts are included.',
    example: 'concept:koopman',
    search: {
      documents: {
        by: 'concept', paths: ['professionIdPaths', 'documentTypeIdPaths'], token: 'personId',
        narrower: [occupationsOfDocuments, occupationsOfPersons, statusesOfPersons, identitiesOfPersons],
      },
      persons: { by: 'concept', paths: ['personOccupation.tree', 'personStatus.tree', 'personIdentity.tree', 'personRelation.tree'] },
      concepts: conceptItself,
      // The types of the other records, and the units and commodities of a conversion
      places: { by: 'concept', paths: ['placeClassification.tree'] },
      ships: { by: 'concept', paths: ['shipClassification.tree'] },
      organisations: { by: 'concept', paths: ['organizationClassification.tree'] },
      polities: { by: 'concept', paths: ['polityType.tree', 'polityDynastyClassification.tree'] },
      conversions: { by: 'concept', paths: ['conversionUnit.tree', 'conversionCommodity.tree'] },
    },
    suggest: {
      heading: 'Concepts',
      from: 'concepts',
      paths: [occupationsOfDocuments, occupationsOfPersons, statusesOfPersons, identitiesOfPersons, typesOfDocuments],
    },
  },
  // What a concept is in: a scheme or a collection of the thesaurus, which are no concepts
  // themselves. The index of the thesaurus names them by their id
  {
    name: 'scheme', label: 'Concept scheme', kind: 'metadata', partOf: 'concept',
    explanation: 'A scheme of the thesaurus, such as Occupations or Commodities: the concepts that are in it. Only the concepts are searched by it.',
    example: 'scheme:occupations',
    search: { concepts: { by: 'value', field: 'conceptScheme.tree', labelled: true } },
  },
  {
    name: 'collection', label: 'Collection', kind: 'metadata', partOf: 'concept',
    explanation: 'A collection of the thesaurus, such as Commodities with ritual uses: the concepts that are in it. Only the concepts are searched by it.',
    example: 'collection:ritual',
    search: { concepts: { by: 'value', field: 'conceptCollection', labelled: true } },
  },

  // Document metadata
  {
    name: 'title', label: 'Title', kind: 'metadata',
    explanation: 'Words in the title of a document. On the other tabs: words in the names of the records.',
    example: 'title:missive',
    search: {
      documents: { by: 'text', field: 'title' },
      persons: recordName,
      places: recordName,
      ships: recordName,
      organisations: recordName,
      polities: recordName,
      concepts: recordName,
      conversions: recordName,
    },
    suggest: { heading: 'Document titles', from: 'titles' },
  },
  {
    name: 'year', label: 'Year', kind: 'year',
    explanation: 'A year, or a period as 1680-1690: the documents and records whose dates overlap it.',
    example: 'year:1680-1690',
    search: {
      documents: overlappingYears,
      // The places and the concepts have no dates
      persons: overlappingYears,
      ships: overlappingYears,
      organisations: overlappingYears,
      polities: overlappingYears,
      conversions: overlappingYears,
    },
  },
  {
    name: 'doctype', aliases: ['documenttype'], label: 'Document type', kind: 'metadata', shownAs: 'concept',
    explanation: 'A type of document, such as a letter. Narrower types are included.',
    example: 'doctype:letter',
    search: {
      documents: { by: 'concept', paths: ['documentTypeIdPaths'] },
      concepts: conceptItself,
    },
    suggest: { heading: 'Document types', from: 'concepts', paths: [typesOfDocuments] },
  },
  {
    name: 'archive', label: 'Archive', kind: 'metadata',
    explanation: 'Words in the description of the part of the archive that a document is in.',
    example: 'archive:"kamer zeeland"',
    // A picked part of the archive is the path to it, from the archive facet
    search: { documents: { by: 'keyword', field: 'archiveDescription', match: 'contains', picked: 'eadIdPaths.tree' } },
  },
  {
    // `inventoryNumber:` is the name of the Elasticsearch field, which the earlier query language used
    name: 'inventory', aliases: ['inventoryNumber'], label: 'Inventory', kind: 'metadata',
    explanation: 'The inventory number of the volume that a document is in.',
    example: 'inventory:1053',
    search: { documents: { by: 'keyword', field: 'inventoryNumber', match: 'exact' } },
  },
  {
    name: 'settlement', label: 'Settlement', kind: 'metadata',
    explanation: 'The settlement that a document was sent from, such as Batavia or Ternate. A document of more than one settlement is found by each of them.',
    example: 'settlement:Ternate',
    search: { documents: { by: 'keyword', field: 'settlement', match: 'exact', separator: settlementSeparator } },
    suggest: { heading: 'Settlements', from: 'values', field: 'settlement', separator: settlementSeparator },
  },
  {
    // The index has the code of a language (`nld`); it is written by its English name or its code
    name: 'language', label: 'Language', kind: 'metadata',
    explanation: 'The language of a document, by its English name or its code, such as French or fra; a wildcard fits either. Nearly all documents are Dutch; a document can have more than one language.',
    example: 'language:French',
    search: { documents: { by: 'keyword', field: 'language', match: 'exact', toValue: toLanguageCode, toValues: findLanguageCodes } },
  },

  // The English translation (#122, section 1.6): a machine translation of every document, as one
  // text in the index since 9 December 2026
  {
    name: 'translation', label: 'English translation', kind: 'translation',
    explanation: 'Words in the English translation of a document. What is between the brackets is searched in the translation, the rest of the query in the original.',
    example: 'translation:(pepper cloves)',
    search: { documents: { by: 'translation', field: 'translation' } },
  },

  // The fields of the earlier query language, so that old links keep working
  {
    name: 'type', label: 'Annotation type', kind: 'category', earlier: true,
    explanation: 'Any annotation of a type, as type:place. Now written place:*.',
    search: { documents: { by: 'annotationType' } },
  },
  {
    name: 'placeId', label: 'Place id', kind: 'object', shownAs: 'place', earlier: true,
    explanation: 'A place by its id in the text. Now a place that is picked from the suggestions.',
    search: { documents: { by: 'token', key: 'placeId' } },
  },
  {
    name: 'personId', label: 'Person id', kind: 'object', shownAs: 'person', earlier: true,
    explanation: 'A concept of a person by its id in the text. Now a concept that is picked from the suggestions.',
    search: { documents: { by: 'token', key: 'personId' } },
  },
];

const fieldsByName = new Map(fieldRegistry.map((field) => [field.name, field]));

/** The field with this name, as the parser writes it in the query tree: by its name, not an alias */
export function findField(name: string): FieldDefinition | undefined {
  return fieldsByName.get(name);
}

/** The field of the documents index with the English translation */
export function findTranslationField(): string | undefined {
  const search = findField('translation')?.search.documents;
  return search?.by === 'translation' ? search.field : undefined;
}

/**
 * The fields of the kinds of annotation in the text, one per kind: a person, a place, an event.
 * These can follow `NOT IN`: a word where it is not tagged as one
 */
export function getAnnotationFields(fields: readonly FieldDefinition[] = fieldRegistry): FieldDefinition[] {
  // A property of persons is found in the annotations of the persons: the same kind, so the first
  // field of a type of annotation stands for it
  const firstOfType = new Map<string, FieldDefinition>();
  for (const field of fields) {
    const { documents } = field.search;
    const type = documents?.by === 'annotation' ? documents.annotationType : documents?.by === 'event' ? 'event' : undefined;
    if (type && !field.earlier && !firstOfType.has(type)) {
      firstOfType.set(type, field);
    }
  }
  return [...firstOfType.values()];
}

/** The name of the field with this name or alias, regardless of case: `inventoryNumber` is `inventory` */
export function toFieldName(nameOrAlias: string): string | undefined {
  const wanted = nameOrAlias.toLowerCase();
  return fieldRegistry
    .find(({ name, aliases = [] }) => [name, ...aliases].some((known) => known.toLowerCase() === wanted))
    ?.name;
}

/** How a tab with records searches a field, when it can */
export function findSearch(field: string, tab: RecordsTab): RecordsSearch | undefined {
  return findField(field)?.search[tab];
}

/** Whether a tab can search a field: the documents, or a tab with records */
export function canSearch(field: string, tab: Tab): boolean {
  return findField(field)?.search[tab] !== undefined;
}

/** The tabs that can search a field */
export function findTabs(field: string): Tab[] {
  return Object.keys(findField(field)?.search ?? {}) as Tab[];
}
