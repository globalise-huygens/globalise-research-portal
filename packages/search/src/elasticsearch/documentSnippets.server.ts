import { z } from 'zod';
import { createServerFn } from '@tanstack/react-start';
import { fetchJson, type LinkedArtNode } from '@globalise/common';
import { idBase, parseDocumentName } from '@globalise/common/uri';
import elastic from './client.server';
import { validateFacets, getSearchQuery, GlobaliseSearchStateSchema } from './elastic.server';
import { locateDocumentHits, toHitsHighlight } from './documentHits.server';
import { toDocumentSnippets } from './locateSnippets';
import { findPageTranslations, locateTranslationSnippets, type PageTranslation } from './pageTranslations';
import { failIfNotWhole, searchTimeout, toTimeoutMessage } from './searchMessages';
import { createTimedCache } from './timedCache';
import { toTranslationSnippet } from './toTranslationSnippet';
import { findTranslationField } from '../fields/fieldRegistry';
import documents from '../indices/documents/index.ts';
import { type DocumentSnippets, maxSnippets, type Snippet, snippetSize, toTranslationHighlight } from '../indices/documents/snippets';

const DocumentSnippetsRequestSchema = GlobaliseSearchStateSchema
  .extend({
    // The name of the document, as the index has it. Its record is read by this name, so nothing
    // else is let through
    document: z.string().min(1).max(100).refine((name) => parseDocumentName(name) !== undefined, 'Not the name of a document'),
    // How many snippets to give, from the first
    limit: z.number().int().min(1).max(maxSnippets),
  }).superRefine((data, ctx) => validateFacets({ ...data, index: 'documents' }, ctx));

// The scans are shown without those of the translation rather than late
const recordTimeout = 5000;
// The translations of the pages of a document, for the next snippets of the same document
const cachedTranslations = createTimedCache({ maxAge: 10 * 60 * 1000, maxEntries: 20, maxKeyLength: 100 });

/**
 * The snippets of one document for a search: how many there are in all, and the first of them, in
 * the order of the text, with the scan that each is on. Those of the English translation come
 * first: who searches the translation reads English (glob-portal-infomodel#122, section 1.6). The
 * result list asks this per document that comes into view. The search of the list can't give
 * them: it gives the best passages of a document, not the first, and not where they are.
 *
 * The index marks every hit in the text of the document, as it does for the viewer (for a long
 * document it gives the passages around the hits: documentHits.server.ts), and the
 * snippets are cut around the hits here, with each hit in the middle of its snippet
 * (cutSnippets.ts): the snippets that the index cuts have their text before the hit. Those of
 * the translation, when the index has it, are still cut by the index.
 */
const documentSnippets = createServerFn({ method: 'POST' })
  .validator(DocumentSnippetsRequestSchema)
  .handler(async ({ data }): Promise<DocumentSnippets> => {
    const translationField = findTranslationField();
    const query = await getSearchQuery(elastic, documents, data.query, {
      selected: data.facets, documentName: data.document, expansions: data.queryExpansions,
    });
    const found = await elastic.search<{ annotatedText?: string }>({
      index: documents.esIndex,
      size: 1,
      _source: ['annotatedText'],
      timeout: searchTimeout,
      query: query ?? undefined,
      highlight: { fields: { annotatedText: toHitsHighlight(data.document), ...toTranslationHighlight(maxSnippets, translationField) } },
    });
    // What Elasticsearch has when it is stopped is a part of the hits: not shown as all of them
    if (found.timed_out) {
      throw new Error(toTimeoutMessage(data.query));
    }
    failIfNotWhole(found);
    const [hit] = found.hits.hits;
    const highlight = hit?.highlight ?? {};
    const ofTranslation = translationField ? highlight[translationField] ?? [] : [];
    // The text of the document with its hits marked, or for a long document the passages around them
    const marked = highlight.annotatedText ?? [];
    const allTranslated = ofTranslation.map(toTranslationSnippet);
    const translated = allTranslated.slice(0, data.limit);
    // All of them, to count the passages of the document
    const original = marked.length === 0
      ? []
      : toDocumentSnippets(await locateDocumentHits(data.document, marked, hit._source?.annotatedText ?? marked[0]), snippetSize);

    return {
      total: ofTranslation.length + original.length,
      totalHits: [...allTranslated, ...original].reduce((count, { hits }) => count + hits.length, 0),
      snippets: [...await withTranslationScans(data.document, translated), ...original.slice(0, data.limit - translated.length)],
    };
  });

export default documentSnippets;

async function withTranslationScans(document: string, snippets: Snippet[]): Promise<Snippet[]> {
  if (snippets.length === 0) {
    return snippets;
  }
  const pages = locateTranslationSnippets(snippets, await fetchPageTranslations(document));
  return snippets.map((snippet, at) => ({ ...snippet, page: pages[at] }));
}

// The translation of each page of a document, from its record on the data server. Without the
// record the snippets of the translation have no scans
async function fetchPageTranslations(document: string): Promise<PageTranslation[]> {
  try {
    return await cachedTranslations(document, async () => findPageTranslations(
      await fetchJson<LinkedArtNode>(`${idBase}/document:${document}`, { signal: AbortSignal.timeout(recordTimeout) }),
    ));
  } catch (error) {
    console.warn(`The record of document ${document} is unavailable: its translation snippets have no scans.`, error);
    return [];
  }
}
