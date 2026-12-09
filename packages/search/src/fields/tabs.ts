import type { EntityTagType } from '@globalise/design';
import { defaultSearchTab, searchTabs, type PrefixedSearchTab, type SearchTab } from '@globalise/router';

/** A tab of the search results. The keys and their order are the router's: a tab is in the url */
export type Tab = SearchTab;

/** A tab with the records of an object type: every tab but the documents */
export type RecordsTab = PrefixedSearchTab;

export type TabDefinition = {
  label: string;
  // What its results are called in a sentence: "No persons found."
  results: string;
  icon: EntityTagType;
  // The Elasticsearch index or alias with its results
  index: string;
  // A field with other names by which a record is found, as text
  alsoNamed?: string;
  // The fields with its first and its last dates, when it has dates: shown, and to sort by
  dates?: { begin: string; end: string };
  // What the years of a result are, when that is not plain: said above them
  datesLabel?: string;
  // The years of a result are read from its record, in place of the dates of the index
  yearsFromRecords?: true;
  // What a result says under its name (glob-portal-infomodel#159): the fields with its types, as
  // the ways to them (hierarchy/paths.ts)
  details?: readonly string[];
  // The field with ways to the records of the tab, in the indexes that name them: a result says
  // what it is part of, the level above it in the ways to it (elasticsearch/findParents.ts)
  partOf?: string;
  // A result says its other names under its name: the other labels of a concept
  otherNames?: boolean;
  // The key of the facet whose values, which are places, are the dots of the globe next to the
  // results. A click on a dot sets that facet. A tab without it has no globe
  globe?: string;
  // How its results are ordered in the archive: by a number with at times a letter after it
  // ("1053", "11008B"), and within one number by a field that sorts as text
  archiveOrder?: { number: string; within: string };
};

/**
 * The index of the documents: the one of 9 December 2026, with a token per word for its annotations
 * (`ner:Place`, `event:Payment`), the translations and the document types. The alias `documents`
 * stays on the index before it until the portal is ready for this one, and a next version is
 * announced (DECISIONS.md, decision 354): this is the one name to change, to that version or back
 * to the alias.
 */
export const documentsIndex = 'annotated-documents.2026.12.09';

// Every index holds the dates of a document or record in the same two fields
const dates = { begin: 'dateBegin', end: 'dateEnd' };

/**
 * The tabs of the search results (glob-portal-infomodel#141): the object types that the reference
 * data pipeline makes an index for (`reference-data-pipeline/data/paths`). Voyages have none: they
 * are part of their ship. A tab whose index has no records is not shown.
 */
export const tabDefinitions: Record<Tab, TabDefinition> = {
  documents: {
    label: 'Documents', results: 'documents', icon: 'document', index: documentsIndex,
    dates,
    // The name of a document has its inventory number and its first scan: the order in a volume
    archiveOrder: { number: 'inventoryNumber', within: 'name' },
    // The settlements that the documents were sent from
    globe: 'settlement',
  },
  persons: {
    label: 'Persons', results: 'persons', icon: 'person', index: 'person-objects',
    dates,
    // The dates of a person are those of what the sources say of them: mostly when they held an
    // occupation or status, so when they appear in the archive. Not when they lived
    datesLabel: 'active',
    globe: 'place',
    // Every occupation of a person is among the statuses too; a result says it once
    details: ['personOccupation', 'personStatus'],
  },
  places: {
    label: 'Places', results: 'places', icon: 'place', index: 'place-objects',
    details: ['placeClassification'],
    partOf: 'place.tree',
    globe: 'place',
  },
  ships: {
    label: 'Ships', results: 'ships', icon: 'ship', index: 'ship-objects',
    dates,
    // The index has few of the dates of a ship: not its wreck, and not its voyages, which are
    // records of their own. The years are the first and the last of all of them, read from the records
    datesLabel: 'active',
    yearsFromRecords: true,
    globe: 'place',
    details: ['shipClassification'],
  },
  // Of the two indexes with organisations, this one has the records as the other object indexes have them
  organisations: {
    label: 'Organisations', results: 'organisations', icon: 'organisation', index: 'organization-objects',
    dates,
    datesLabel: 'active',
    globe: 'place',
    details: ['organizationClassification'],
  },
  polities: {
    label: 'Polities & rulers', results: 'polities', icon: 'polity', index: 'polity-objects',
    // `related` has the names of the rulers of a polity
    alsoNamed: 'related',
    dates,
    globe: 'place',
    details: ['polityType'],
  },
  // Under the label of a concept are its other labels: the alternative ones, in every language
  concepts: { label: 'Concepts', results: 'concepts', icon: 'concept', index: 'thesaurus-objects', otherNames: true },
  conversions: {
    label: 'Conversions', results: 'conversions', icon: 'conversion', index: 'conversion-objects',
    dates,
    globe: 'place',
  },
};

export const tabs: readonly Tab[] = searchTabs;
export const recordsTabs = tabs.filter((tab): tab is RecordsTab => tab !== defaultSearchTab);
export const defaultTab: Tab = defaultSearchTab;

export const isRecordsTab = (tab: Tab): tab is RecordsTab => tab !== defaultSearchTab;

/** The indexes with the records of the object types: where a record that a value names is looked up */
export const recordIndexes = recordsTabs.map((tab) => tabDefinitions[tab].index);
