/*
 * Writes `src/data/geonamesPlaces.json`: the names and the coordinates of the places that the
 * records name by their address at GeoNames. The facets show them by these names, and the globe
 * at these places, when the gazetteer does not have them.
 *
 * Run it when the records have new places:
 *   1. download and unpack https://download.geonames.org/export/dump/allCountries.zip (1.8 GB unpacked)
 *   2. pnpm --filter @globalise/search places:build <path to allCountries.txt>
 * It asks the search index which GeoNames addresses the records have, and reads their names from
 * the file.
 */
import { createReadStream } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { type GeonamesPlace, type GeonamesPlacesFile, readGeonamesLine, toGeonamesId } from '../geonames.ts';

const search = 'https://search.globalise.nl';
// The fields in which the records name places. A value is the way to a place (hierarchy/paths.ts);
// the index has every level of the ways as a value of the field with `.tree` after its name, and
// only that one can be listed
const placeFields: Record<string, string[]> = {
  'person-objects': ['place.tree'],
  'ship-objects': ['place.tree', 'shipDeparture.tree', 'shipArrival.tree'],
  'organization-objects': ['place.tree'],
  'polity-objects': ['place.tree'],
  'conversion-objects': ['place.tree'],
};
// A GeoNames address at the end of a way: at its top, or below another place
const geonamesLevel = '(.*\\|)?https?://sws\\.geonames\\.org/.*';
const output = fileURLToPath(new URL('../../data/geonamesPlaces.json', import.meta.url));

const [allCountries] = process.argv.slice(2);
if (!allCountries) {
  console.error('Give the path of allCountries.txt, from https://download.geonames.org/export/dump/allCountries.zip');
  process.exit(1);
}

type Answer = { aggregations: Record<string, { buckets: { key: string }[] }> };

// The GeoNames numbers of the places that the records of an index name
async function findGeonamesIds(index: string, fields: string[]): Promise<string[]> {
  const response = await fetch(`${search}/${index}/_search`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      size: 0,
      aggs: Object.fromEntries(fields.map((field) => [field, { terms: { field, size: 50000, include: geonamesLevel } }])),
    }),
  });
  if (!response.ok) {
    throw new Error(`The index ${index} could not be asked for its places: ${response.status}`);
  }
  const { aggregations } = await response.json() as Answer;
  return Object.values(aggregations).flatMap(({ buckets }) => buckets.flatMap(({ key }) => toGeonamesId(key.slice(key.lastIndexOf('|') + 1)) ?? []));
}

const found = await Promise.all(Object.entries(placeFields).map(([index, fields]) => findGeonamesIds(index, fields)));
const wanted = new Set(found.flat());
console.log(`${wanted.size} places of GeoNames in the records`);

const names = new Map<string, GeonamesPlace>();
for await (const line of createInterface({ input: createReadStream(allCountries), crlfDelay: Infinity })) {
  const place = readGeonamesLine(line);
  if (place && wanted.has(place[0])) {
    names.set(...place);
  }
}

const file: GeonamesPlacesFile = {
  generated: new Date().toISOString().slice(0, 10),
  source: 'GeoNames (https://www.geonames.org), CC BY 4.0',
  places: Object.fromEntries([...names].sort(([a], [b]) => Number(a) - Number(b))),
};
// One place on a line: new places are a small change of the file
await writeFile(output, [
  '{',
  `  "generated": ${JSON.stringify(file.generated)},`,
  `  "source": ${JSON.stringify(file.source)},`,
  '  "places": {',
  Object.entries(file.places).map(([id, place]) => `    ${JSON.stringify(id)}: ${JSON.stringify(place)}`).join(',\n'),
  '  }',
  '}',
  '',
].join('\n'));
console.log(`Written to ${output}: ${names.size} of ${wanted.size} places have a name at GeoNames`);
