import { describe, expect, it } from 'vitest';
import type { QueryDslQueryContainer } from '@elastic/elasticsearch/lib/api/types';
import elastic from './client.server';
import { findHitsInPassages, findHitsInText } from './findHitsInText';
import { toAnnotationToken } from '../fields/annotationTypes';
import { documentsIndex } from '../fields/tabs';
import { snippetSize } from '../indices/documents/snippets';

// Compares, on the live documents index, the hits of a long document from the passages around
// them with those of its whole text. Not part of `pnpm test`:
//   LIVE_INDEX=true pnpm vitest run packages/search/src/elasticsearch/findHitsInText.live.spec.ts
const describeLive = describe.skipIf(process.env.LIVE_INDEX !== 'true');

// A document of 499 scans: the index writes all of its text with the hits marked in two seconds.
// The longest documents can't be compared here: their whole text takes longer than the ten seconds
// that the client waits. They were compared by hand (DECISIONS.md, decision 376)
const document = 'NL-HaNA_1.04.02_1190_0011-0509';
const timeout = 30_000;

async function marked(query: QueryDslQueryContainer, numberOfFragments: number) {
  const result = await elastic.search<{ annotatedText: string }>({
    index: documentsIndex,
    size: 1,
    _source: ['annotatedText'],
    query: { bool: { must: [{ term: { name: document } }, query] } },
    highlight: { fields: { annotatedText: { type: 'annotated', number_of_fragments: numberOfFragments, fragment_size: snippetSize } } },
  });
  const [hit] = result.hits.hits;
  return { text: hit._source!.annotatedText, marks: hit.highlight!.annotatedText };
}

describeLive(findHitsInPassages.name, () => {
  it.each<[string, QueryDslQueryContainer]>([
    ['a common word', { match_phrase: { annotatedText: { query: 'den' } } }],
    ['any place', { term: { annotatedText: { value: toAnnotationToken('Place') } } }],
    ['any person', { term: { annotatedText: { value: toAnnotationToken('Person') } } }],
    ['Batavia as a place', { intervals: { annotatedText: { match: { query: 'placeId:GLOB2_894', analyzer: 'keyword' } } } }],
  ])('places the hits of %s where the whole text has them', async (_name, query) => {
    const [{ text, marks: [whole] }, { marks: passages }] = await Promise.all([marked(query, 0), marked(query, 10_000)]);
    const toPlaces = (hits: { start: number; end: number }[]) => hits.map(({ start, end }) => `${start}-${end}`);

    const { plainText, hits } = findHitsInPassages(passages, text);
    const places = new Set(toPlaces(hits));

    expect(hits.length).toBeGreaterThan(50);
    // No hit on a hit that is already there, and each on its own word
    expect(places.size).toBe(hits.length);
    expect(hits.filter(({ start, end, value }) => plainText.slice(start, end) !== value)).toEqual([]);
    // The hits of the whole text, but for a word that is written against the word before it
    // (`gouvern„r`, `maij:t`): of those the index itself marks another part in a passage than in
    // the whole text. One in thousands of the persons, none of the others
    const missed = toPlaces(findHitsInText(whole, text).hits).filter((place) => !places.has(place));
    expect(missed.length).toBeLessThanOrEqual(hits.length / 1000);
  }, timeout);
});
