import { type GeonamesPlacesFile, toGeonamesId } from './geonames';

let loaded: Promise<Record<string, string>> | undefined;

/**
 * The name at GeoNames of a place that a record names by its address there, when the file of
 * names has it (places/build/cli.ts). The file is read once, as text, when it is first asked for.
 */
export async function getGeonamesNames(): Promise<(address: string) => string | undefined> {
  loaded ??= import('../data/geonamesPlaces.json?raw').then(({ default: text }) => (JSON.parse(text) as GeonamesPlacesFile).places);
  const places = await loaded;
  return (address) => {
    const id = toGeonamesId(address);
    return id === undefined ? undefined : places[id];
  };
}
