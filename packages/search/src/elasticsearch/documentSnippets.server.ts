import { z } from 'zod';
import { createServerFn } from '@tanstack/react-start';
import elastic from './client.server';
import { validateFacets, getSearchQuery, GlobaliseSearchStateSchema } from './elastic.server';
import { locateSnippets } from './locateSnippets';
import { parseAnnotatedText } from './parseAnnotatedText';
import { searchTimeout, toTimeoutMessage } from './searchMessages';
import { findTextOffsets } from './textOffsets.server';
import { toSnippet } from './toSnippet';
import { selectTextRangeMappings } from './selectTextRangeMappings.server';
import documents from '../indices/documents/index.ts';
import { type DocumentSnippets, maxSnippets } from '../indices/documents/snippets';

const DocumentSnippetsRequestSchema = GlobaliseSearchStateSchema
  .extend({
    // The name of the document, as the index has it
    document: z.string().min(1).max(100),
    // How many snippets to give, from the first
    limit: z.number().int().min(1).max(maxSnippets),
  }).superRefine((data, ctx) => validateFacets({ ...data, index: 'documents' }, ctx));

/**
 * The snippets of one document for a search: how many there are in all, and the first of them, in
 * the order of the text, with the scan that each is on. The result list asks this per document
 * that comes into view. The search of the list can't give them: it gives the best passages of a
 * document, not the first, and not where they are.
 */
const documentSnippets = createServerFn({ method: 'POST' })
  .validator(DocumentSnippetsRequestSchema)
  .handler(async ({ data }): Promise<DocumentSnippets> => {
    const query = await getSearchQuery(elastic, documents, data.query, {
      selected: data.facets, documentName: data.document, expansions: data.queryExpansions,
    });
    const [found, plainText] = await Promise.all([
      elastic.search({
        index: documents.esIndex,
        size: 1,
        _source: false,
        timeout: searchTimeout,
        query: query ?? undefined,
        highlight: { fields: { annotatedText: { type: 'annotated', number_of_fragments: maxSnippets } } },
      }),
      fetchPlainText(data.document),
    ]);
    // What Elasticsearch has when it is stopped is a part of the snippets: not shown as all of them
    if (found.timed_out) {
      throw new Error(toTimeoutMessage(data.query));
    }
    const all = found.hits.hits[0]?.highlight?.annotatedText ?? [];
    const listed = all.slice(0, data.limit).map(toSnippet);
    const mappings = selectTextRangeMappings(data.document);
    const scans = locateSnippets(listed, plainText, mappings, await findTextOffsets(data.document, plainText, mappings));

    return { total: all.length, snippets: listed.map((snippet, at) => ({ ...snippet, scan: scans[at] })) };
  });

export default documentSnippets;

// The text of a document without its annotations: what the offsets of the offset database count in
async function fetchPlainText(document: string): Promise<string> {
  const found = await elastic.search<{ annotatedText?: string }>({
    index: documents.esIndex,
    size: 1,
    _source: ['annotatedText'],
    query: { term: { name: document } },
  });
  return parseAnnotatedText(found.hits.hits[0]?._source?.annotatedText ?? '').plainText;
}
