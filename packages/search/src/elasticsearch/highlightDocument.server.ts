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
import { findTextOffsets } from './textOffsets.server';

import type { ManifestSearchState } from '../utils/getManifestSearchState';
import documents from '../indices/documents/index.ts';
import type { QueryExpansions } from '../indices/indexTypes';
import { cachePromise } from './cachePromise';
import fetchQueryExpansion, { toAllExpansions } from '../queryExpansion/fetchQueryExpansion';
import getExpandableTerms from '../queryExpansion/getExpandableTerms';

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
    // The offset database counts in the text of the document, which the index has with repeats
    const toTextOffset = await findTextOffsets(data.docDbId, plainText, mappings);
    const hitRanges = esHits.map(({ start, end }) => ({ start: toTextOffset(start), end: toTextOffset(end) }));
    const htrOffsetsPerHit = calculateHtrOffsets(hitRanges, mappings);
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

// The variants of the words of a query, kept so that the hits of a search don't each ask kweepeer.
// Without an answer of kweepeer the words are searched as written; that is not kept
const allExpansions = new Map<string, Promise<QueryExpansions>>();
const maxKept = 1000;

async function fetchAllExpansions(terms: string[]): Promise<QueryExpansions> {
  if (allExpansions.size >= maxKept) {
    allExpansions.clear();
  }
  try {
    return await cachePromise(allExpansions, terms.join('|'), async () => toAllExpansions(await fetchQueryExpansion(terms)));
  } catch {
    return {};
  }
}

async function fetchAnnotatedText(request: ManifestSearchState): Promise<string | undefined> {
  const { docDbId } = request;
  // The viewer only knows the query. It searches every spelling variant, as the search page does
  // as long as none is deselected, so that a hit on a variant is a hit in the viewer too
  const expansions = request.queryExpansions ?? await fetchAllExpansions([...getExpandableTerms(request.query)]);
  const query = await getSearchQuery(elastic, documents, request.query, {
    selected: request.facets, documentName: docDbId, expansions,
  });
  const result = await elastic.search({
    // Highlighted documents are only used with the 'documents' index, so it's hardcoded below
    index: documents.esIndex,
    size: 1,
    _source: false,
    highlight: {
      fields: {
        annotatedText: { type: 'annotated', number_of_fragments: 0 },
      },
    },
    query: query ?? undefined,
  });
  return result.hits.hits[0]?.highlight?.annotatedText[0];
}
