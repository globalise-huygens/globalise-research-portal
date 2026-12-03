import { defaultTab, tabs, type Tab } from './tabs';

type FacetBase = {
  // Its name in the url; after the name of the tab for every tab but the documents: `persons.occupation`
  key: string;
  label: string;
  // The field of the query language that "add to search" writes a value as: `status` for
  // `status:"…"`. Or `byRecordType`, for values that are records of more than one type. Without
  // it, the values can't be added to the search: no field of the query language asks for them
  pill?: string;
};

/** A period in years. The index holds dates: the first in `start`, the last in `end` */
export type RangeFacet = FacetBase & {
  type: 'range';
  start: string;
  end: string;
  // What has only a first or only a last date counts by that date: the records can have one of
  // the two, the documents always have both
  orOneDate?: boolean;
};

/** Values in a hierarchy. `tree` holds every level of the path to a value, as `a|b|c` */
export type HierarchyFacet = FacetBase & {
  type: 'hierarchy';
  tree: string;
  // The id of the pill of a value is its whole path, and not its last level, which is the id of
  // the value itself: a concept
  pillOfPath?: boolean;
  // The levels are concepts of the thesaurus, by their id: a value has a record, and so a card
  ofConcepts?: boolean;
};

/** What separates the levels of a path in the indexes: `a|b|c` */
export const pathSeparator = '|';

/**
 * A list of values. What a value of `field` is says how it is shown:
 * - `records`: the id of a place, concept, person or organisation, shown by the label of its record;
 * - `names`: a name, shown as it is;
 * - `schemes`: the id of a concept scheme or collection, which are not in an index: shown by the
 *   label of its record in the thesaurus.
 */
export type TermsFacet = FacetBase & StoredField & {
  type: 'terms';
  field: string;
  values: 'records' | 'names' | 'schemes';
  // Not listed next to the results: its values are too many to be a list, and the globe sets it
  hidden?: boolean;
};

type StoredField = {
  // The index has the field with its records but can't search it: a search reads it from the
  // records (elasticsearch/storedFields.ts). To take away when the mapping of the index has the field
  stored?: boolean;
};

/**
 * Concepts of the thesaurus in their hierarchy: a tree with the number of results per level.
 * `field` holds the concept itself, as its address. The index does not have the concepts above it;
 * those come from the hierarchy of the thesaurus (hierarchy/), so a ticked level is also every
 * concept below it.
 */
export type ConceptsFacet = FacetBase & StoredField & {
  type: 'concepts';
  field: string;
  // The concept schemes are the first level of the tree
  fromSchemes?: boolean;
  // The values are the results themselves (the concepts of the Concepts tab): the tree has the
  // levels above them only, and a level counts the concepts below it
  ofResults?: boolean;
};

export type FacetDefinition = RangeFacet | HierarchyFacet | TermsFacet | ConceptsFacet;

/** `pill` of a facet whose values are written as a pill of the type of their record: a person as `person:` */
export const byRecordType = 'byRecordType';

/** The field of the query language for a record of each type that a facet can hold */
export const pillOfRecordType: Readonly<Record<string, string>> = {
  Person: 'person',
  Group: 'organisation',
  Place: 'place',
  Concept: 'concept',
};

/**
 * The years of the date facet, and the length of a bar of its histogram (glob-portal-infomodel#66).
 * One bar after 1799: a few documents, and more persons and polities, are dated after it.
 */
export const dateRange = { from: 1600, to: 1824, step: 25 } as const;

// The object indexes hold the dates of a record in the same two fields. The date means the same on
// every tab, so it has the same key on each, and a selected period carries over
const recordDate: RangeFacet = {
  type: 'range', key: 'date', label: 'Date', start: 'dateBegin', end: 'dateEnd', orOneDate: true, pill: 'year',
};
const recordPlace: TermsFacet = { type: 'terms', key: 'place', label: 'Place', field: 'place', values: 'records', pill: 'place' };

/**
 * The facets of each tab, in the order they are shown (glob-portal-infomodel#148 and
 * `docs/search-results-per-tab.md`). The fields are those of the index of the tab
 * (`reference-data-pipeline/data/paths`). A facet whose field is not filled or can't be filtered
 * yet is not here: DECISIONS.md lists them.
 */
export const tabFacets: Record<Tab, readonly FacetDefinition[]> = {
  documents: [
    { type: 'range', key: 'date', label: 'Date', start: 'startDate', end: 'endDate', pill: 'year' },
    { type: 'hierarchy', key: 'ead', label: 'Archive', tree: 'eadIdPaths.tree', pill: 'archive', pillOfPath: true },
    { type: 'hierarchy', key: 'document_type', label: 'Document type', tree: 'documentTypeIdPaths.tree', pill: 'doctype', ofConcepts: true },
  ],
  persons: [
    recordDate,
    recordPlace,
    { type: 'concepts', key: 'occupation', label: 'Occupation', field: 'personOccupation.tree', pill: 'profession' },
    // Every occupation of a person is among the statuses of the index too: the facet shows the
    // index as it is. So its concepts are of more than one scheme, and the schemes are its first level
    { type: 'concepts', key: 'status', label: 'Status', field: 'personStatus', pill: 'status', fromSchemes: true },
    { type: 'concepts', key: 'identity', label: 'Identity', field: 'personIdentity', pill: 'identity' },
    { type: 'concepts', key: 'relation', label: 'Relation', field: 'personRelation', pill: 'concept' },
    { type: 'terms', key: 'polity', label: 'Polity', field: 'personPolity', values: 'names', pill: 'polity' },
  ],
  places: [
    { type: 'concepts', key: 'type', label: 'Place type', field: 'placeClassification', pill: 'concept' },
    // `place:` on this tab is the place itself, not the places within it
    { type: 'terms', key: 'part_of', label: 'Part of', field: 'placeHierarchy.tree', values: 'records' },
    // The name of the country of today that the place is in. No field of the query language asks for it
    { type: 'terms', key: 'country', label: 'Country', field: 'placeCountry', values: 'names', stored: true },
    // The place itself: a dot of the globe. `id` is the address of a record
    { type: 'terms', key: 'place', label: 'Place', field: 'id', values: 'records', hidden: true },
  ],
  ships: [
    recordDate,
    recordPlace,
    { type: 'concepts', key: 'type', label: 'Ship type', field: 'shipClassification', pill: 'concept' },
    // A ship is owned by a person or by an organisation
    { type: 'terms', key: 'owner', label: 'Owner', field: 'shipOwner', values: 'records', pill: byRecordType },
    { type: 'terms', key: 'departure', label: 'Voyage departure place', field: 'shipDeparture', values: 'records', pill: 'place' },
    { type: 'terms', key: 'arrival', label: 'Voyage arrival place', field: 'shipArrival', values: 'records', pill: 'place' },
  ],
  organisations: [
    recordDate,
    recordPlace,
    { type: 'concepts', key: 'type', label: 'Organisation type', field: 'organizationClassification', pill: 'concept', stored: true },
  ],
  polities: [
    recordDate,
    recordPlace,
    { type: 'concepts', key: 'type', label: 'Polity type', field: 'polityType', pill: 'concept' },
    { type: 'concepts', key: 'dynasty_type', label: 'Dynasty type', field: 'polityDynastyClassification', pill: 'concept' },
    { type: 'terms', key: 'dynasty', label: 'Dynasty', field: 'polityDynasty', values: 'names', pill: 'polity' },
    { type: 'terms', key: 'ruler', label: 'Ruler', field: 'polityRuler', values: 'records', pill: 'person' },
  ],
  concepts: [
    // The thesaurus itself: the schemes, and below them the concepts that have concepts below them.
    // `id` is the concept of a record. A scheme is no concept, so it is no pill; the levels below it are
    { type: 'concepts', key: 'scheme', label: 'Concept scheme', field: 'id', pill: 'concept', fromSchemes: true, ofResults: true },
    // A collection is no concept either
    { type: 'terms', key: 'collection', label: 'Collection', field: 'conceptCollection', values: 'schemes' },
  ],
  conversions: [
    recordDate,
    recordPlace,
    { type: 'concepts', key: 'unit', label: 'Unit', field: 'conversionUnit', pill: 'concept' },
    { type: 'concepts', key: 'commodity', label: 'Commodity', field: 'conversionCommodity', pill: 'concept' },
  ],
};

export function findFacet(tab: Tab, key: string): FacetDefinition | undefined {
  return tabFacets[tab].find((facet) => facet.key === key);
}

/**
 * The key of a facet of a tab in the url and in the selected values of all tabs. The documents have
 * their facets under their own key (`ead`), the other tabs under their name and the key
 * (`persons.occupation`), so that each tab remembers its own selection. The date has its own key
 * on every tab: it is shared.
 */
export function toStateKey(tab: Tab, facet: FacetDefinition): string {
  return tab === defaultTab || facet.type === 'range' ? facet.key : `${tab}.${facet.key}`;
}

/** Every facet of every tab by its key in the url; a shared facet once */
export const facetsByStateKey: ReadonlyMap<string, FacetDefinition> = new Map(
  tabs.flatMap((tab) => tabFacets[tab].map((facet) => [toStateKey(tab, facet), facet] as const)),
);
