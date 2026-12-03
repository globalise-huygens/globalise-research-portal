/*
 * Reads the hierarchy of the thesaurus from its records and writes it to
 * `src/data/conceptHierarchy.json`, which the facets make their trees from.
 *
 * Run it when the thesaurus has changed: `pnpm --filter @globalise/search hierarchy:build`.
 * It asks the search index which concepts and schemes there are, and the thesaurus for the record
 * of each: some 9,400 requests.
 */
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {
  type ConceptHierarchyFile, type ThesaurusRecord, toConceptEntry, toSchemeEntry, toThesaurusId,
} from '../thesaurusRecords.ts';

const index = 'https://search.globalise.nl/thesaurus-objects/_search';
const thesaurus = 'https://data.globalise.huygens.knaw.nl/hdl:20.500.14722/thesaurus:';
const output = fileURLToPath(new URL('../../data/conceptHierarchy.json', import.meta.url));

// As many records as are asked at the same time, and as often as one is asked again when it fails
const concurrency = 12;
const attempts = 4;

// As many concepts as the index gives in one answer
const maxConcepts = 10000;

type IndexAnswer = {
  hits: { total: { value: number }; hits: { _id: string }[] };
  aggregations: { schemes: { buckets: { key: string }[] } };
};

async function findIds(): Promise<{ concepts: string[]; schemes: string[] }> {
  const response = await fetch(index, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      size: maxConcepts,
      track_total_hits: true,
      _source: false,
      sort: ['_doc'],
      aggs: { schemes: { terms: { field: 'conceptScheme', size: 1000 } } },
    }),
  });
  if (!response.ok) {
    throw new Error(`The index could not be asked for its concepts: ${response.status}`);
  }
  const { hits, aggregations } = await response.json() as IndexAnswer;
  if (hits.total.value > hits.hits.length) {
    // A file without some of the concepts would show those outside the hierarchy
    throw new Error(`The index has ${hits.total.value} concepts, more than the ${maxConcepts} that are read at once: read them in parts`);
  }
  return {
    concepts: hits.hits.map(({ _id }) => toThesaurusId(_id)),
    schemes: aggregations.schemes.buckets.map(({ key }) => toThesaurusId(key)),
  };
}

async function readRecord(id: string, attempt = 1): Promise<ThesaurusRecord> {
  try {
    const response = await fetch(`${thesaurus}${encodeURIComponent(id)}`, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) {
      throw new Error(`status ${response.status}`);
    }
    return await response.json() as ThesaurusRecord;
  } catch (error) {
    if (attempt >= attempts) {
      throw new Error(`The record ${id} could not be read: ${String(error)}`, { cause: error });
    }
    await new Promise((resolve) => { setTimeout(resolve, 1000 * attempt); });
    return readRecord(id, attempt + 1);
  }
}

// The records of the ids, a few at a time, in the order of the ids
async function readRecords(ids: string[]): Promise<ThesaurusRecord[]> {
  const records = new Array<ThesaurusRecord>(ids.length);
  let next = 0;
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (next < ids.length) {
      const at = next++;
      records[at] = await readRecord(ids[at]);
      if ((at + 1) % 1000 === 0) {
        console.log(`${at + 1} of ${ids.length} records`);
      }
    }
  }));
  return records;
}

const ids = await findIds();
console.log(`${ids.concepts.length} concepts and ${ids.schemes.length} schemes in the index`);

const sorted = { concepts: ids.concepts.sort(), schemes: ids.schemes.sort() };
const schemes = await readRecords(sorted.schemes);
const concepts = await readRecords(sorted.concepts);

const hierarchy: ConceptHierarchyFile = {
  generated: new Date().toISOString().slice(0, 10),
  source: thesaurus,
  schemes: Object.fromEntries(sorted.schemes.map((id, at) => [id, toSchemeEntry(schemes[at])])),
  concepts: Object.fromEntries(sorted.concepts.map((id, at) => [id, toConceptEntry(concepts[at])])),
};
// One concept on a line: a change of the thesaurus is a small change of the file
const lines = (entries: Record<string, unknown>) => Object.entries(entries)
  .map(([id, entry]) => `    ${JSON.stringify(id)}: ${JSON.stringify(entry)}`).join(',\n');
await writeFile(output, [
  '{',
  `  "generated": ${JSON.stringify(hierarchy.generated)},`,
  `  "source": ${JSON.stringify(hierarchy.source)},`,
  `  "schemes": {\n${lines(hierarchy.schemes)}\n  },`,
  `  "concepts": {\n${lines(hierarchy.concepts)}\n  }`,
  '}',
  '',
].join('\n'));

const withBroader = Object.values(hierarchy.concepts).filter(({ broader }) => broader.length > 0).length;
console.log(`Written to ${output}: ${withBroader} of ${sorted.concepts.length} concepts have a broader concept`);
