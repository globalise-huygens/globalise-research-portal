import { settlementSeparator } from './fieldRegistry';
import { defaultTab, tabs, type Tab } from './tabs';

type FacetBase = {
  // Its name in the url; after the name of the tab for every tab but the documents: `persons.occupation`
  key: string;
  label: string;
  // The field of the query language that "add to search" writes a value as: `status` for
  // `status:"…"`. Or `byRecordType`, for values that are records of more than one type. Without
  // it, the values can't be added to the search: no field of the query language asks for them.
  // Every facet has one since 8 December (Lodewijk: a + everywhere)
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
 *   label of its record in the thesaurus;
 * - `languages`: the code of a language (`nld`), shown by its English name (fields/languages.ts).
 */
export type TermsFacet = FacetBase & {
  type: 'terms';
  field: string;
  values: 'records' | 'names' | 'schemes' | 'languages';
  // Not listed next to the results: its values are too many to be a list, and the globe sets it
  hidden?: boolean;
  // The field joins several values with this between them (`Batavia,Surat`): each is listed by
  // itself, with the results of every joined value that it is a part of
  separator?: string;
};

/**
 * Records in their hierarchy: concepts of the thesaurus, places. A tree with the number of results
 * per level, of which the first level is a list as that of a `terms` facet. `field` has the ways
 * to the records (hierarchy/paths.ts): each from broad to narrow, as the ids of the records in
 * their index (`thesaurus:…|thesaurus:…`, `place:…`). A ticked level is also everything below it.
 * A value that is no record, a place outside the gazetteer, is a level of its own.
 */
export type RecordTreeFacet = FacetBase & {
  type: 'recordTree';
  field: string;
  // The values are the results themselves (the concepts of the Concepts tab): the tree has the
  // levels above them only, and a level has no row for itself
  ofResults?: boolean;
};

export type FacetDefinition = RangeFacet | HierarchyFacet | TermsFacet | RecordTreeFacet;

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

// The object indexes hold the dates of a record in the same two fields as the documents. The date
// means the same on every tab, so it has the same key on each, and a selected period carries over
const recordDate: RangeFacet = {
  type: 'range', key: 'date', label: 'Date', start: 'dateBegin', end: 'dateEnd', orOneDate: true, pill: 'year',
};
// The places that a record has to do with, each under the places that it is part of
const recordPlace: RecordTreeFacet = { type: 'recordTree', key: 'place', label: 'Place', field: 'place.tree', pill: 'place' };

/**
 * The facets of each tab, in the order they are shown (glob-portal-infomodel#148 and
 * `docs/search-results-per-tab.md`). The fields are those of the index of the tab
 * (`reference-data-pipeline/data/paths`). A facet whose field is not filled or can't be filtered
 * yet is not here: DECISIONS.md lists them.
 */
export const tabFacets: Record<Tab, readonly FacetDefinition[]> = {
  documents: [
    { type: 'range', key: 'date', label: 'Date', start: 'dateBegin', end: 'dateEnd', pill: 'year' },
    { type: 'hierarchy', key: 'ead', label: 'Archive', tree: 'eadIdPaths.tree', pill: 'archive', pillOfPath: true },
    { type: 'hierarchy', key: 'document_type', label: 'Document type', tree: 'documentTypeIdPaths.tree', pill: 'doctype', ofConcepts: true },
    // The settlement that a document was sent from, by its name: the index has no record of the
    // place for it (`settlementId` is empty), so it is a list and not a tree of places
    {
      type: 'terms', key: 'settlement', label: 'Settlement', field: 'settlement', values: 'names', pill: 'settlement',
      separator: settlementSeparator,
    },
    // A document can have more than one language
    { type: 'terms', key: 'language', label: 'Language', field: 'language', values: 'languages', pill: 'language' },
  ],
  persons: [
    recordDate,
    recordPlace,
    { type: 'recordTree', key: 'occupation', label: 'Occupation', field: 'personOccupation.tree', pill: 'profession' },
    // Every occupation of a person is among the statuses of the index too: the facet shows the index as it is
    { type: 'recordTree', key: 'status', label: 'Status', field: 'personStatus.tree', pill: 'status' },
    { type: 'recordTree', key: 'identity', label: 'Identity', field: 'personIdentity.tree', pill: 'identity' },
    { type: 'recordTree', key: 'relation', label: 'Relation', field: 'personRelation.tree', pill: 'concept' },
    // The names of polities, which the index has as ways of one level
    { type: 'terms', key: 'polity', label: 'Polity', field: 'personPolity.tree', values: 'names', pill: 'polity' },
  ],
  places: [
    { type: 'recordTree', key: 'type', label: 'Place type', field: 'placeClassification.tree', pill: 'concept' },
    // The places that a place has to do with, mostly the ones it is part of, each under the places
    // that it is part of itself. Called "Place", as on the other tabs (Lodewijk, 7 December); its
    // key is from when it was "Part of". A picked `place:` on this tab is the place with the
    // places within it (fields/fieldRegistry.ts), which is what a row of this filter is
    { type: 'recordTree', key: 'part_of', label: 'Place', field: 'place.tree', pill: 'place' },
    // The name of the country of today that the place is in
    { type: 'terms', key: 'country', label: 'Country', field: 'placeCountry', values: 'names', pill: 'country' },
    // The place itself: a dot of the globe. `id` is the address of a record. Its chip reads as
    // that of the filter above: both say which places
    { type: 'terms', key: 'place', label: 'Place', field: 'id', values: 'records', hidden: true },
  ],
  ships: [
    recordDate,
    recordPlace,
    { type: 'recordTree', key: 'type', label: 'Ship type', field: 'shipClassification.tree', pill: 'concept' },
    // A ship is owned by a person or by an organisation
    { type: 'terms', key: 'owner', label: 'Owner', field: 'shipOwner', values: 'records', pill: byRecordType },
    { type: 'recordTree', key: 'departure', label: 'Voyage departure place', field: 'shipDeparture.tree', pill: 'place' },
    { type: 'recordTree', key: 'arrival', label: 'Voyage arrival place', field: 'shipArrival.tree', pill: 'place' },
  ],
  organisations: [
    recordDate,
    recordPlace,
    { type: 'recordTree', key: 'type', label: 'Organisation type', field: 'organizationClassification.tree', pill: 'concept' },
  ],
  polities: [
    recordDate,
    recordPlace,
    { type: 'recordTree', key: 'type', label: 'Polity type', field: 'polityType.tree', pill: 'concept' },
    { type: 'recordTree', key: 'dynasty_type', label: 'Dynasty type', field: 'polityDynastyClassification.tree', pill: 'concept' },
    { type: 'terms', key: 'dynasty', label: 'Dynasty', field: 'polityDynasty', values: 'names', pill: 'polity' },
    { type: 'terms', key: 'ruler', label: 'Ruler', field: 'polityRuler', values: 'records', pill: 'person' },
  ],
  concepts: [
    // A scheme is no concept: it has a field of its own. The ways of the index start at a top
    // concept, not at its scheme, and a concept is in schemes of its own: so the schemes are a list
    { type: 'terms', key: 'scheme', label: 'Concept scheme', field: 'conceptScheme.tree', values: 'schemes', pill: 'scheme' },
    // The thesaurus itself: the concepts that have concepts below them
    { type: 'recordTree', key: 'broader', label: 'Broader concept', field: 'conceptPath.tree', pill: 'concept', ofResults: true },
    // A collection is no concept either
    { type: 'terms', key: 'collection', label: 'Collection', field: 'conceptCollection', values: 'schemes', pill: 'collection' },
  ],
  conversions: [
    recordDate,
    recordPlace,
    { type: 'recordTree', key: 'unit', label: 'Unit', field: 'conversionUnit.tree', pill: 'concept' },
    { type: 'recordTree', key: 'commodity', label: 'Commodity', field: 'conversionCommodity.tree', pill: 'concept' },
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
