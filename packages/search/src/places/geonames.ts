/**
 * The names of places that the records name by their address at GeoNames and that the gazetteer
 * does not have: mostly the birthplaces of persons. Made from the files of GeoNames
 * (places/build/cli.ts); GeoNames is licensed under CC BY 4.0, https://www.geonames.org.
 */
export type GeonamesPlacesFile = {
  generated: string;
  source: string;
  // By the number of the place at GeoNames: its name there
  places: Record<string, string>;
};

/** The number of a place at GeoNames, from its address there: `http://sws.geonames.org/2673730/` */
export function toGeonamesId(address: string): string | undefined {
  return /^https?:\/\/sws\.geonames\.org\/(\d+)\/?$/.exec(address)?.[1];
}

/** The line of a place in the file of GeoNames with all places: its number and its name */
export function readGeonamesLine(line: string): [id: string, name: string] | undefined {
  const [id, name] = line.split('\t');
  return id && name ? [id, name] : undefined;
}
