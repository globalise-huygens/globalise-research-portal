import type { EntityTagType } from '@globalise/design';
import type { TreeQuery } from '@knaw-huc/searchfield';
import type { QueryDslQueryContainer, SearchHighlight, SearchHit } from '@elastic/elasticsearch/lib/api/types';
import type { ComponentType } from 'react';

export type SearchIndex<Hit, Result extends DocumentIndexModel> = { key: string } & SearchIndexQuery<Hit, Result> & SearchIndexView<Result>;

// Code that works for every index (like getSearchQuery) can't use SearchIndex<unknown, DocumentIndexModel>:
// an index such as documents doesn't fit it, because its ResultComponent only accepts document results.

// What the server needs to search an index. Has no `ResultComponent`, so every index fits `SearchIndexQuery` with its defaults
export type SearchIndexQuery<Hit = unknown, Result extends DocumentIndexModel = DocumentIndexModel> = {
  esIndex: string;
  // queryExpansions maps a search word to its selected expansions; an index may ignore them
  compile(query: TreeQuery, queryExpansions?: Record<string, string[]>): QueryDslQueryContainer | null;
  hierarchyFacets: Record<string, HierarchyFacet>;
  rangeFacets: Record<string, RangeFacet>;
  source: string[];
  highlight?: SearchHighlight;
  toResult(hit: SearchHit<Hit>): Result;
};

// What the browser needs to show an index: tab label, icon and result card.
export type SearchIndexView<Result extends DocumentIndexModel = DocumentIndexModel> = {
  label: string;
  icon: EntityTagType;
  ResultComponent: ComponentType<{ result: Result }>;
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
  begin: string;
  end: string;
  subline: string[];
};