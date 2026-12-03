import type { EntityTagType } from '@globalise/design';
import type { TreeQuery } from '@knaw-huc/searchfield';
import type { QueryDslQueryContainer, SearchHighlight, SearchHit } from '@elastic/elasticsearch/lib/api/types';
import type { Client } from '@elastic/elasticsearch';
import type { ComponentType } from 'react';
import type { Period } from './dateText';

export type SearchIndex<Hit, Result extends DocumentIndexModel> = { key: string } & SearchIndexQuery<Hit, Result> & SearchIndexView<Result>;

// Code that works for every index (like getSearchQuery) can't use SearchIndex<unknown, DocumentIndexModel>:
// an index such as documents doesn't fit it, because its ResultComponent only accepts document results.

// What the server needs to search an index. Has no `ResultComponent`, so every index fits `SearchIndexQuery` with its defaults
export type SearchIndexQuery<Hit = unknown, Result extends DocumentIndexModel = DocumentIndexModel> = {
  esIndex: string;
  compile(query: TreeQuery, context: CompileContext): Promise<QueryDslQueryContainer | null>;
  hierarchyFacets: Record<string, HierarchyFacet>;
  rangeFacets: Record<string, RangeFacet>;
  source: string[];
  highlight?: SearchHighlight;
  // The ids in a hit that its result shows by their labels
  getLabelledIds?(hit: SearchHit<Hit>): string[];
  // `labels` has the labels of those ids, of all the hits of a page of results
  toResult(hit: SearchHit<Hit>, labels: Labels): Result;
};

/** The labels of records, by the id of the record */
export type Labels = ReadonlyMap<string, string>;

// What the browser needs to show an index: tab label, icon and result card.
export type SearchIndexView<Result extends DocumentIndexModel = DocumentIndexModel> = {
  label: string;
  icon: EntityTagType;
  // What a result shows below its two lines; the records show nothing more
  ResultComponent?: ComponentType<{ result: Result }>;
};

export type QueryExpansions = Record<string, string[]>;

export type CompileContext = {
  // To look up what the query refers to. Given by the server function, because this file is also
  // loaded in the browser, where the client can't be
  elastic: Client;
  // The selected spelling variants per word or phrase of the query
  expansions?: QueryExpansions;
};

export type HierarchyFacet = {
  tree: string;
};

export type RangeFacet = {
  buckets: string;
  start: string;
  end: string;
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
