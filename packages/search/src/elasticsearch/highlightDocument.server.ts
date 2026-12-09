import { z } from 'zod';
import type { HtrHit, SearchHitRef } from '@globalise/common/document';
import { createServerFn } from '@tanstack/react-start';
import elastic from './client.server';
import { validateFacets, getSearchQuery, GlobaliseSearchStateSchema } from './elastic.server';
import { type AnnotatedSegment, isHit, parseAnnotatedText } from './parseAnnotatedText';
import { getSnippetOffsets } from './getSnippetOffsets';
import { calculateHtrOffsets } from './calculateHtrOffsets';
import { findActiveEsHitIndex } from './findActiveEsHitIndex';
import { findFirstHitIndex } from './findFirstHitIndex';
import { mergeContinuousOffsets } from './mergeContinuousOffsets.ts';
import { selectTextRangeMappings } from './selectTextRangeMappings.server';

import type { ManifestSearchState } from '../utils/getManifestSearchState';
import documents from '../indices/documents/index.ts';

export type DocumentHighlights = {
  hits: HtrHit[];
  locatedHitIndex: number | null;
};

const HighlightDocumentRequestSchema = GlobaliseSearchStateSchema
  .extend({
    docDbId: z.string(),
    target: z.union([
      z.object({ snippet: z.string() }),
      z.object({ hitIndex: z.number().int().min(0) }),
    ]),
  }).superRefine((data, ctx) => validateFacets({ ...data, index: 'documents' }, ctx));

const highlightDocument = createServerFn({ method: 'POST' })
  .validator(HighlightDocumentRequestSchema)
  .handler(async ({ data }): Promise<DocumentHighlights> => {
    const annotatedText = await fetchAnnotatedText(data);
    if (!annotatedText) {
      return { hits: [], locatedHitIndex: null };
    }
    const { plainText, segments } = parseAnnotatedText(annotatedText);
    const esHits = segments.filter(isHit);
    const mappings = selectTextRangeMappings(data.docDbId);
    const htrOffsetsPerHit = calculateHtrOffsets(esHits, mappings);
    const hits = esHits.flatMap((_, esHitIndex) => {
      const htrOffsets = htrOffsetsPerHit[esHitIndex];
      const mergedOffsets = mergeContinuousOffsets(htrOffsets, '-\n'.length);
      return mergedOffsets.map((offsets, pageOffsetsIndex) => ({
        id: `urn:globalise:search-hit:${esHitIndex}-${pageOffsetsIndex}`,
        ...offsets,
        esHitIndex,
      }));
    });
    return { hits, locatedHitIndex: locateHitIndex(hits, data.target, plainText, esHits) };
  });

export default highlightDocument;

function locateHitIndex(
  hits: HtrHit[],
  target: SearchHitRef,
  plainText: string,
  esHits: AnnotatedSegment[],
): number | null {
  if ('snippet' in target) {
    const esHitIndex = findActiveEsHitIndex(esHits, getSnippetOffsets(plainText, target.snippet));
    return findFirstHitIndex(hits, esHitIndex);
  }
  return hits[target.hitIndex] ? target.hitIndex : null;
}

async function fetchAnnotatedText(request: ManifestSearchState): Promise<string | undefined> {
  const { docDbId } = request;
  const query = getSearchQuery(documents, request.query, { selected: request.facets, documentName: docDbId }, request.queryExpansions);
  const result = await elastic.search({
    // Highlighted documents are only used with the 'documents' index, so it's hardcoded below
    index: documents.esIndex,
    size: 1,
    _source: false,
    script_fields: { [leadingWhitespace]: {
      script: { source: leadingWhitespaceScript } },
    },
    highlight: {
      fields: {
        annotatedText: {
          type: 'annotated',
          // Return full document with all hits:
          number_of_fragments: 0,
        },
      },
    },
    query: query ?? undefined,
  });
  const [hit] = result.hits.hits;
  const highlightedText = hit?.highlight?.annotatedText[0];
  if (highlightedText === undefined) {
    return undefined;
  }
  const { fields } = hit;
  if (!hasLeadingWhitespaceField(fields)) {
    throw new Error(`Missing ${leadingWhitespace}`);
  }
  const [trimmedFromStart] = fields.textTrimmedFromStart;
  return trimmedFromStart + highlightedText;
}

/**
 * Painless script to find whitespace at the start of a document, because
 * whitespace is stripped by elasticsearch when asking for all hits in the full
 * document (see: `number_of_fragments: 0`).
 * In {@link fetchAnnotatedText} we can correct the annotated text by prepending
 * the annotatedText with the leading whitespace.
 * The script matches all whitespace at the start of the text.
 *
 * TODO: remove once whitespace has been removed from indexed document texts
 */
const leadingWhitespaceScript = String.raw`
  Matcher leading = /^\p{javaWhitespace}*/.matcher(params._source.annotatedText);
  leading.find();
  return leading.group();
`;
const leadingWhitespace = 'textTrimmedFromStart';
type LeadingWhitespaceField = Record<
  typeof leadingWhitespace, [string]
>;

function hasLeadingWhitespaceField(
  fields: Record<string, unknown> | undefined,
): fields is LeadingWhitespaceField {
  const values = fields?.[leadingWhitespace];
  return Array.isArray(values) && typeof values[0] === 'string';
}
