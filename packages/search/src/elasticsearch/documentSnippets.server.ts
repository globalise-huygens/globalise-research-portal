import { z } from 'zod';
import { createServerFn } from '@tanstack/react-start';
import elastic from './client.server';
import { validateFacets, getSearchQuery, GlobaliseSearchStateSchema } from './elastic.server';
import { locateSnippets } from './locateSnippets';
import { parseAnnotatedText } from './parseAnnotatedText';
import { searchTimeout } from './searchMessages';
import { selectTextRangeMappings } from './selectTextRangeMappings.server';
import { createTimedCache, oneHour } from './timedCache';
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
 * The snippets of one document for a search: how many there are in all, and the first of them
 * with the scan that each is on. The result list asks this per document that comes into view:
 * the search itself only gives the first snippets, without their scans.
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
      keptText(data.document, () => fetchPlainText(data.document)),
    ]);
    const all = found.hits.hits[0]?.highlight?.annotatedText ?? [];
    const listed = all.slice(0, data.limit);
    const scans = locateSnippets(listed, plainText, selectTextRangeMappings(data.document));

    return { total: all.length, snippets: listed.map((text, at) => ({ text, scan: scans[at] })) };
  });

export default documentSnippets;

// The text of a document does not depend on the search, and "show more" asks for it again. A few
// are kept: the longest are megabytes
const keptText = createTimedCache({ maxAge: oneHour / 6, maxEntries: 20, maxKeyLength: 100 });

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
