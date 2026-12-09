import file from '../data/settlementPlaces.json?raw';

/**
 * The settlements of the documents as places. The documents index has the settlement that a
 * document was sent from by its name (`Batavia`); `settlementPlaces.json` has the place of each
 * (places/build/settlements.ts), which is where its dot is on the globe. When the index has the
 * place of a settlement itself (`settlementId`), the file and its script can go.
 */
export type SettlementPlacesFile = {
  generated: string;
  // The documents index that the settlements were read from
  index: string;
  // Per settlement the id of its place as the indexes have it: `place:GLOB2_894_HUM_1`
  settlements: Record<string, string>;
};

// Read as text, as the other file of places is: the project does not list its data files
const places: Readonly<Record<string, string>> = (JSON.parse(file) as SettlementPlacesFile).settlements;

/** The id of the place of a settlement; none for a settlement that the index got after the file was made */
export function toSettlementPlace(settlement: string): string | undefined {
  return places[settlement];
}
