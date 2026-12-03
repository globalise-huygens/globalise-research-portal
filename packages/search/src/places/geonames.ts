/** A place at GeoNames: its name there, and where it is */
export type GeonamesPlace = [name: string, longitude: number, latitude: number];

/**
 * The places that the records name by their address at GeoNames and that the gazetteer does not
 * have: mostly the birthplaces of persons. Made from the files of GeoNames (places/build/cli.ts);
 * GeoNames is licensed under CC BY 4.0, https://www.geonames.org.
 */
export type GeonamesPlacesFile = {
  generated: string;
  source: string;
  // By the number of the place at GeoNames
  places: Record<string, GeonamesPlace>;
};

/** The number of a place at GeoNames, from its address there: `http://sws.geonames.org/2673730/` */
export function toGeonamesId(address: string): string | undefined {
  return /^https?:\/\/sws\.geonames\.org\/(\d+)\/?$/.exec(address)?.[1];
}

/** The line of a place in the file of GeoNames with all places: its number, its name and where it is */
export function readGeonamesLine(line: string): [id: string, place: GeonamesPlace] | undefined {
  const [id, name, , , latitude, longitude] = line.split('\t');
  const point = [Number(longitude), Number(latitude)] as const;
  return id && name && point.every(Number.isFinite) && latitude !== '' ? [id, [name, ...point]] : undefined;
}
