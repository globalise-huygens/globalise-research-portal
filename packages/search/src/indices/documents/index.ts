import type { SearchIndex } from '../indexTypes';
import type { DocumentSearchResult, ElasticDocument } from './documentsTypes';
import { tabFacets } from '../../fields/facets';
import { findTranslationField } from '../../fields/fieldRegistry';
import { tabDefinitions } from '../../fields/tabs';
import compileQuery from './compileQuery.server';
import resolveQuery from '../resolveQuery.server';
import whyNotSearched from '../whyNotSearched';
import { shownSnippets, toSnippetHighlight } from './snippets';
import { toDocumentResult } from './toResult';

const { label, icon, index } = tabDefinitions.documents;

const documents: SearchIndex<ElasticDocument, DocumentSearchResult> = {
  key: 'documents',
  label,
  icon,
  esIndex: index,
  // A query with a field that is about records alone (`country:`) is not searched in the documents
  compile: async (query, { elastic, expansions }) => (whyNotSearched(query, 'documents')
    ? null
    : compileQuery(query, { resolved: await resolveQuery(elastic, query), expansions })),
  facets: tabFacets.documents,
  source: [
    'identifier',
    'name',
    'title',
    'settlement',
    'scanCount',
    'archiveDescription',
    'dateBegin',
    'dateEnd',
  ],
  // Only counted, for the room that a result keeps for its snippets. They are not shown: these are
  // the best passages of a document, and a result shows the first, in the order of the text
  // (documentSnippets.server.ts)
  highlight: toSnippetHighlight(shownSnippets, findTranslationField()),
  toResult: toDocumentResult,
};
export default documents;
