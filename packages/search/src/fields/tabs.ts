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
  // A field with other names by which a record is found, held as whole values
  alsoNamed?: string;
};

/**
 * The tabs of the search results (glob-portal-infomodel#141): the object types that the reference
 * data pipeline makes an index for (`reference-data-pipeline/data/paths`). Voyages have none: they
 * are part of their ship. A tab whose index has no records is not shown.
 */
export const tabDefinitions: Record<Tab, TabDefinition> = {
  documents: { label: 'Documents', results: 'documents', icon: 'document', index: 'documents' },
  persons: { label: 'Persons', results: 'persons', icon: 'person', index: 'person-objects' },
  places: { label: 'Places', results: 'places', icon: 'place', index: 'place-objects' },
  ships: { label: 'Ships', results: 'ships', icon: 'ship', index: 'ship-objects' },
  // Of the two indexes with organisations, this one has the records as the other object indexes have them
  organisations: { label: 'Organisations', results: 'organisations', icon: 'organisation', index: 'organization-objects' },
  // `related` has the names of the rulers of a polity
  polities: { label: 'Polities & rulers', results: 'polities', icon: 'polity', index: 'polity-objects', alsoNamed: 'related' },
  concepts: { label: 'Concepts', results: 'concepts', icon: 'concept', index: 'thesaurus-objects' },
  conversions: { label: 'Conversions', results: 'conversions', icon: 'conversion', index: 'conversion-objects' },
};

export const tabs: readonly Tab[] = searchTabs;
export const recordsTabs = tabs.filter((tab): tab is RecordsTab => tab !== defaultSearchTab);
export const defaultTab: Tab = defaultSearchTab;

export const isRecordsTab = (tab: Tab): tab is RecordsTab => tab !== defaultSearchTab;
