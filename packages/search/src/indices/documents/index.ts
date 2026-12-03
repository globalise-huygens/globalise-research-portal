import type { SearchIndex } from '../indexTypes';
import { DocumentResultContent } from './DocumentResultContent';
import type { DocumentSearchResult, ElasticDocument } from './documentsTypes';
import { hierarchyFacets, rangeFacets } from './facets';
import compileQuery from './compileQuery.server';
import resolveQuery from '../resolveQuery.server';
import { toDocumentResult } from './toResult';

const documents: SearchIndex<ElasticDocument, DocumentSearchResult> = {
  key: 'documents',
  label: 'Documents',
  icon: 'document',
  esIndex: 'documents',
  compile: async (query, { elastic, expansions }) =>
    compileQuery(query, { resolved: await resolveQuery(elastic, query), expansions }),
  hierarchyFacets: hierarchyFacets,
  rangeFacets: rangeFacets,
  source: [
    'identifier',
    'name',
    'inventoryNumber',
    'title',
    'settlement',
    'startDate',
    'endDate',
  ],
  highlight: { fields: { annotatedText: { type: 'annotated' } } },
  toResult: toDocumentResult,
  ResultComponent: DocumentResultContent,
};
export default documents;
