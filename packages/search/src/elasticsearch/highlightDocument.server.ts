import { z } from 'zod';
import type { Offsets } from '@knaw-huc/faceted-search-react';
import type { HtrHit, SearchHitRef } from '@globalise/common/document';
import { createServerFn } from '@tanstack/react-start';
import elastic from './client.server';
import { validateFacets, getSearchQuery, GlobaliseSearchStateSchema } from './elastic.server';
import type { AnnotatedSegment } from './parseAnnotatedText';
import { findHitsInText } from './findHitsInText';
import { getSnippetOffsets } from './getSnippetOffsets';
import { calculateHtrOffsets } from './calculateHtrOffsets';
import { findActiveEsHitIndex } from './findActiveEsHitIndex';
import { findFirstHitIndex } from './findFirstHitIndex';
import { mergeContinuousOffsets } from './mergeContinuousOffsets.ts';
import { countThroughDocument } from './scanOffsets';
import { selectTextRangeMappings } from './selectTextRangeMappings.server';
import { findTextRanges } from './textOffsets.server';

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
    // No longer than the name of a document and the text of a snippet ever are
    docDbId: z.string().max(100),
    target: z.union([
      z.object({ snippet: z.string().max(5000) }),
      z.object({ hitIndex: z.number().int().min(0) }),
    ]),
  }).superRefine((data, ctx) => validateFacets({ ...data, index: 'documents' }, ctx));

const highlightDocument = createServerFn({ method: 'POST' })
  .validator(HighlightDocumentRequestSchema)
  .handler(async ({ data }): Promise<DocumentHighlights> => {
    const found = await fetchAnnotatedText(data);
    if (!found) {
      return { hits: [], locatedHitIndex: null };
    }
    const { plainText, hits: esHits } = findHitsInText(found.markedText, found.annotatedText);
    const mappings = countThroughDocument(selectTextRangeMappings(data.docDbId));
    // The offset database counts in the text of the document, which the index has with repeats
    const toTextRange = await findTextRanges(data.docDbId, plainText, mappings);
    const places = esHits.map(toTextRange);
    const htrOffsetsPerHit = calculateHtrOffsets(places, mappings);
    // A hit in text that the index has twice is the hit in the text that it repeats: one hit of the document
    const firstAtPlace = toFirstAtPlace(places);
    const hits = esHits.flatMap((_, esHitIndex) => {
      if (firstAtPlace[esHitIndex] !== esHitIndex) {
        return [];
      }
      // A hit in text that the document does not have is nowhere on a scan
      const htrOffsets = htrOffsetsPerHit[esHitIndex].filter(({ start, end }) => end > start);
      const mergedOffsets = mergeContinuousOffsets(htrOffsets, '-\n'.length);
      return mergedOffsets.map((offsets, pageOffsetsIndex) => ({
        id: `urn:globalise:search-hit:${esHitIndex}-${pageOffsetsIndex}`,
        ...offsets,
        esHitIndex,
      }));
    });
    return { hits, locatedHitIndex: locateHitIndex(hits, data.target, plainText, esHits, firstAtPlace) };
  });

export default highlightDocument;

// Per place, the first of the places that are the same
function toFirstAtPlace(places: Offsets[]): number[] {
  const first = new Map<string, number>();
  return places.map(({ start, end }, at) => {
    const place = `${start}-${end}`;
    if (!first.has(place)) {
      first.set(place, at);
    }
    return first.get(place)!;
  });
}

// `firstAtPlace`: per hit of the index, the first hit that is the same place in the document
function locateHitIndex(
  hits: HtrHit[],
  target: SearchHitRef,
  plainText: string,
  esHits: AnnotatedSegment[],
  firstAtPlace: number[],
): number | null {
  if ('snippet' in target) {
    const esHitIndex = findActiveEsHitIndex(esHits, getSnippetOffsets(plainText, target.snippet));
    return findFirstHitIndex(hits, esHitIndex === null ? null : firstAtPlace[esHitIndex]);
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

// The text of a document as the index has it, and with the hits of a search marked in it
type FoundDocument = {
  annotatedText: string;
  markedText: string;
};

async function fetchAnnotatedText(request: ManifestSearchState): Promise<FoundDocument | undefined> {
  const { docDbId } = request;
  // The viewer only knows the query. It searches every spelling variant, as the search page does
  // as long as none is deselected, so that a hit on a variant is a hit in the viewer too
  const expansions = request.queryExpansions ?? await fetchAllExpansions([...getExpandableTerms(request.query)]);
  const query = await getSearchQuery(elastic, documents, request.query, {
    selected: request.facets, documentName: docDbId, expansions,
  });
  const result = await elastic.search<{ annotatedText?: string }>({
    // Highlighted documents are only used with the 'documents' index, so it's hardcoded below
    index: documents.esIndex,
    size: 1,
    // The text itself too: the places of the hits are counted in it (findHitsInText)
    _source: ['annotatedText'],
    highlight: {
      fields: {
        annotatedText: { type: 'annotated', number_of_fragments: 0 },
      },
    },
    query: query ?? undefined,
  });
  const [hit] = result.hits.hits;
  const markedText = hit?.highlight?.annotatedText[0];
  return markedText === undefined ? undefined : { markedText, annotatedText: hit._source?.annotatedText ?? markedText };
}
