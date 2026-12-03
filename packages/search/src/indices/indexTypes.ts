import type { EntityTagType } from '@globalise/design';
import type { TreeQuery } from '@knaw-huc/searchfield';
import type {
  MappingRuntimeFields, QueryDslQueryContainer, SearchHighlight, SearchHit,
} from '@elastic/elasticsearch/lib/api/types';
import type { Client } from '@elastic/elasticsearch';
import type { FacetDefinition } from '../fields/facets';
import type { Period } from './dateText';

export type SearchIndex<Hit, Result extends DocumentIndexModel> = { key: string } & SearchIndexQuery<Hit, Result> & SearchIndexView;

// What the server needs to search an index. Every index fits `SearchIndexQuery` with its defaults,
// for code that works for every index (like getSearchQuery)
export type SearchIndexQuery<Hit = unknown, Result extends DocumentIndexModel = DocumentIndexModel> = {
  esIndex: string;
  compile(query: TreeQuery, context: CompileContext): Promise<QueryDslQueryContainer | null>;
  // The facets of its tab, by which its results can be filtered (fields/facets.ts)
  facets: readonly FacetDefinition[];
  // The fields that the index can't search and that a search reads from the records (storedFields.ts)
  runtimeMappings?: MappingRuntimeFields;
  source: string[];
  highlight?: SearchHighlight;
  // The ids in a hit that its result shows by their labels
  getLabelledIds?(hit: SearchHit<Hit>): string[];
  // `labels` has the labels of those ids, of all the hits of a page of results
  toResult(hit: SearchHit<Hit>, labels: Labels): Result;
};

/** The labels of records, by the id of the record */
export type Labels = ReadonlyMap<string, string>;

// What the browser needs to show an index: the label and the icon of its tab. Not the component
// of a result: that asks the server for more, and the server functions load the indexes
export type SearchIndexView = {
  label: string;
  icon: EntityTagType;
};

export type QueryExpansions = Record<string, string[]>;

export type CompileContext = {
  // To look up what the query refers to. Given by the server function, because this file is also
  // loaded in the browser, where the client can't be
  elastic: Client;
  // The selected spelling variants per word or phrase of the query
  expansions?: QueryExpansions;
};

export type DocumentIndexModel = {
  id: string;
  type: EntityTagType;
  title: string;
  // When it is from: a year or a day, or the first and the last of a period. Empty when the index
  // has no dates for it
  period: Period;
  // What is under the title, as the parts of one line
  subline: string[];
};
