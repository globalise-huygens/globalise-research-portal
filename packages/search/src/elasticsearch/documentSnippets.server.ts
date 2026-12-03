import { z } from 'zod';
import { createServerFn } from '@tanstack/react-start';
import type { LinkedArtNode } from '@globalise/common';
import { idBase } from '@globalise/common/uri';
import elastic from './client.server';
import { validateFacets, getSearchQuery, GlobaliseSearchStateSchema } from './elastic.server';
import { locateSnippets } from './locateSnippets';
import { findPageTranslations, locateTranslationSnippets } from './pageTranslations';
import { parseAnnotatedText } from './parseAnnotatedText';
import { searchTimeout, toTimeoutMessage } from './searchMessages';
import { selectTextRangeMappings } from './selectTextRangeMappings.server';
import { findTextOffsets } from './textOffsets.server';
import { toSnippet, toTranslationSnippet } from './toSnippet';
import { findTranslationField } from '../fields/fieldRegistry';
import documents from '../indices/documents/index.ts';
import { type DocumentSnippets, maxSnippets, type Snippet, toSnippetHighlight } from '../indices/documents/snippets';

const DocumentSnippetsRequestSchema = GlobaliseSearchStateSchema
  .extend({
    // The name of the document, as the index has it
    document: z.string().min(1).max(100),
    // How many snippets to give, from the first
    limit: z.number().int().min(1).max(maxSnippets),
  }).superRefine((data, ctx) => validateFacets({ ...data, index: 'documents' }, ctx));

// The scans are shown without those of the translation rather than late
const recordTimeout = 5000;

/**
 * The snippets of one document for a search: how many there are in all, and the first of them, in
 * the order of the text, with the scan that each is on. Those of the English translation come
 * first: who searches the translation reads English (glob-portal-infomodel#122, section 1.6). The
 * result list asks this per document that comes into view. The search of the list can't give
 * them: it gives the best passages of a document, not the first, and not where they are.
 */
const documentSnippets = createServerFn({ method: 'POST' })
  .validator(DocumentSnippetsRequestSchema)
  .handler(async ({ data }): Promise<DocumentSnippets> => {
    const translationField = findTranslationField();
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
        highlight: toSnippetHighlight(maxSnippets, translationField),
      }),
      fetchPlainText(data.document),
    ]);
    // What Elasticsearch has when it is stopped is a part of the snippets: not shown as all of them
    if (found.timed_out) {
      throw new Error(toTimeoutMessage(data.query));
    }
    const highlight = found.hits.hits[0]?.highlight ?? {};
    const ofTranslation = translationField ? highlight[translationField] ?? [] : [];
    const ofText = highlight.annotatedText ?? [];
    const translated = ofTranslation.slice(0, data.limit).map(toTranslationSnippet);
    const original = ofText.slice(0, data.limit - translated.length).map(toSnippet);

    return {
      total: ofTranslation.length + ofText.length,
      snippets: [...await withTranslationScans(data.document, translated), ...await withScans(data.document, original, plainText)],
    };
  });

export default documentSnippets;

// `plainText` is the text of the document in the index, in which the snippets are found
async function withScans(document: string, snippets: Snippet[], plainText: string): Promise<Snippet[]> {
  const mappings = selectTextRangeMappings(document);
  const scans = locateSnippets(snippets, plainText, mappings, await findTextOffsets(document, plainText, mappings));
  return snippets.map((snippet, at) => ({ ...snippet, scan: scans[at] }));
}

async function withTranslationScans(document: string, snippets: Snippet[]): Promise<Snippet[]> {
  if (snippets.length === 0) {
    return snippets;
  }
  const scans = locateTranslationSnippets(snippets, await fetchPageTranslations(document));
  return snippets.map((snippet, at) => ({ ...snippet, scan: scans[at] }));
}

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

// The translation of each page of a document, from its record on the data server. Without the
// record the snippets of the translation have no scans
async function fetchPageTranslations(document: string) {
  try {
    const response = await fetch(`${idBase}/document:${document}`, { signal: AbortSignal.timeout(recordTimeout) });
    if (!response.ok) {
      throw new Error(`${response.status} ${response.statusText}`);
    }
    return findPageTranslations(await response.json() as LinkedArtNode);
  } catch (error) {
    console.warn(`The record of document ${document} is unavailable: its translation snippets have no scans.`, error);
    return [];
  }
}
