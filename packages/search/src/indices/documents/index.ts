import type { SearchIndex } from '../indexTypes';
import { DocumentResultContent } from './DocumentResultContent';
import type { DocumentSearchResult, ElasticDocument } from './documentsTypes';
import { hierarchyFacets, rangeFacets } from './facets';
import parseQuery from './parseQuery.server';
import { toDocumentResult } from './toResult';

const documents: SearchIndex<ElasticDocument, DocumentSearchResult> = {
  key: 'documents',
  label: 'Documents',
  icon: 'document',
  // esIndex: 'documents',
  // TODO: once documents index is updated, remove line:
  esIndex: 'annotated-documents.2026.12.09',
  compile: (query, queryExpansions) => parseQuery(query, queryExpansions),
  hierarchyFacets: hierarchyFacets,
  rangeFacets: rangeFacets,
  source: [
    'identifier',
    'name',
    'scanCount',
    'archiveDescription',
    'title',
    'settlement',
    'dateBegin',
    'dateEnd',
    // TODO: once documents index is updated, remove:
    'startDate',
    'endDate',
  ],
  highlight: { fields: {
    annotatedText: { type: 'annotated', number_of_fragments: 3 } },
  },
  toResult: toDocumentResult,
  ResultComponent: DocumentResultContent,
};
export default documents;
