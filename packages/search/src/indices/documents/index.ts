import type { SearchIndex } from '../indexTypes';
import { DocumentResultContent } from './DocumentResultContent';
import type { DocumentSearchResult, ElasticDocument } from './documentsTypes';
import { tabDefinitions } from '../../fields/tabs';
import { hierarchyFacets, rangeFacets } from './facets';
import compileQuery from './compileQuery.server';
import resolveQuery from '../resolveQuery.server';
import { maxSnippets } from './snippets';
import { toDocumentResult } from './toResult';

const { label, icon, index } = tabDefinitions.documents;

const documents: SearchIndex<ElasticDocument, DocumentSearchResult> = {
  key: 'documents',
  label,
  icon,
  esIndex: index,
  compile: async (query, { elastic, expansions }) =>
    compileQuery(query, { resolved: await resolveQuery(elastic, query), expansions }),
  hierarchyFacets: hierarchyFacets,
  rangeFacets: rangeFacets,
  source: [
    'identifier',
    'name',
    'title',
    'settlement',
    'scanCount',
    'archiveDescription',
    'startDate',
    'endDate',
  ],
  // One snippet more than is listed, to know whether a document has more than that
  highlight: { fields: { annotatedText: { type: 'annotated', number_of_fragments: maxSnippets + 1 } } },
  toResult: toDocumentResult,
  ResultComponent: DocumentResultContent,
};
export default documents;
