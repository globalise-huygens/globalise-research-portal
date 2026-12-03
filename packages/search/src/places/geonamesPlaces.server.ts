import { type GeonamesPlace, type GeonamesPlacesFile, toGeonamesId } from './geonames';

let loaded: Promise<Record<string, GeonamesPlace>> | undefined;

/**
 * The name and the coordinates at GeoNames of a place that a record names by its address there,
 * when the file has it (places/build/cli.ts). The file is read once, as text, when it is first
 * asked for. When it can't be read, the next call tries again.
 */
export async function getGeonamesPlaces(): Promise<(address: string) => GeonamesPlace | undefined> {
  loaded ??= import('../data/geonamesPlaces.json?raw')
    .then(({ default: text }) => (JSON.parse(text) as GeonamesPlacesFile).places)
    .catch((error: unknown) => {
      loaded = undefined;
      throw error;
    });
  const places = await loaded;
  return (address) => {
    const id = toGeonamesId(address);
    return id === undefined ? undefined : places[id];
  };
}
