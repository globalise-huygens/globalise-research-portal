/*
 * Writes `src/data/settlementPlaces.json`: for each settlement that the documents index names
 * (`Batavia`), the id of its place (`place:GLOB2_894_HUM_1`). The index has the settlement of a
 * document by its name alone (`settlementId` is empty); which place it is, is in the record of a
 * document: where it was made. With the file the search shows the settlements on the globe.
 *
 * Run it when the documents index has new settlements, with the name of the documents index (`documentsIndex` in fields/tabs.ts):
 *   pnpm --filter @globalise/search settlements:build annotated-documents.2026.12.09
 * It asks the index for the settlements, and reads the records of three documents of each for
 * their place.
 */
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { SettlementPlacesFile } from '../settlementPlaces.ts';

const search = 'https://search.globalise.nl';
const records = 'https://id.globalise.nl/hdl:20.500.14722';
const output = fileURLToPath(new URL('../../data/settlementPlaces.json', import.meta.url));
// As many documents of a settlement as are read for its place: the place that most of them name
const sampled = 3;
// What the index writes between the settlements of a document (`settlementSeparator` in fields/fieldRegistry.ts)
const settlementSeparator = ',';

const [documentsIndex] = process.argv.slice(2);
if (!documentsIndex) {
  console.error('Give the name of the documents index: `documentsIndex` in src/fields/tabs.ts');
  process.exit(1);
}

type Buckets = { buckets: { key: string }[] };

async function ask<Answer>(index: string, body: object): Promise<Answer> {
  const response = await fetch(`${search}/${index}/_search`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(`The index ${index} could not be asked: ${response.status}`);
  }
  return await response.json() as Answer;
}

// The settlements of the index: the parts of its values, which join the settlements of a document
async function findSettlements(): Promise<string[]> {
  const { aggregations } = await ask<{ aggregations: { names: Buckets } }>(documentsIndex, {
    size: 0, aggs: { names: { terms: { field: 'settlement', size: 10000 } } },
  });
  const parts = aggregations.names.buckets.flatMap(({ key }) => key.split(settlementSeparator).map((name) => name.trim()));
  return [...new Set(parts.filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

// The id of the place where a document was made, as the indexes have it (`place:GLOB2_894`)
async function findPlaceOfDocument(document: string): Promise<string | undefined> {
  const response = await fetch(`${records}/document:${document}`, { headers: { accept: 'application/json' } });
  if (!response.ok) {
    return undefined;
  }
  const { produced_by: production } = await response.json() as { produced_by?: { took_place_at?: unknown } };
  const [place] = [production?.took_place_at ?? []].flat() as (string | { id?: string })[];
  const address = typeof place === 'string' ? place : place?.id;
  return address?.slice(address.lastIndexOf('/') + 1);
}

// The place that most of the sampled documents of a settlement name
async function findPlace(settlement: string): Promise<string | undefined> {
  const { hits } = await ask<{ hits: { hits: { _id: string }[] } }>(documentsIndex, {
    size: sampled, _source: false, query: { term: { settlement } },
  });
  const places = (await Promise.all(hits.hits.map(({ _id }) => findPlaceOfDocument(_id)))).filter((place) => place !== undefined);
  const count = (place: string) => places.filter((other) => other === place).length;
  return [...places].sort((a, b) => count(b) - count(a))[0];
}

const settlements = await findSettlements();
const found: [string, string][] = [];
for (const settlement of settlements) {
  const place = await findPlace(settlement);
  console.log(`${settlement}: ${place ?? 'no place in the records of its documents'}`);
  if (place) {
    found.push([settlement, place]);
  }
}

const file: SettlementPlacesFile = {
  generated: new Date().toISOString().slice(0, 10),
  index: documentsIndex,
  settlements: Object.fromEntries(found),
};
// One settlement on a line: a new one is a small change of the file
await writeFile(output, [
  '{',
  `  "generated": ${JSON.stringify(file.generated)},`,
  `  "index": ${JSON.stringify(file.index)},`,
  '  "settlements": {',
  found.map(([settlement, place]) => `    ${JSON.stringify(settlement)}: ${JSON.stringify(place)}`).join(',\n'),
  '  }',
  '}',
  '',
].join('\n'));
console.log(`Written to ${output}: ${found.length} of ${settlements.length} settlements have a place`);
