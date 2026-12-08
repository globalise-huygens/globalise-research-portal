/**
 * The concepts of a concept pill, by their id in the thesaurus: those that match its value, and
 * those with the concepts below them as far as they were looked up (for the text of the documents)
 */
export type ResolvedConcepts = {
  ids: string[];
  withNarrower: string[];
};

/**
 * What the pills of a query refer to in the reference data, by the key of the pill (`toLookupKey`):
 * looked up before the query is compiled, so that compiling needs no requests
 */
export type ResolvedQuery = {
  concepts: Record<string, ResolvedConcepts>;
  // Every spelling of a record, or of the records with a name
  names: Record<string, string[]>;
  // The picked record, or the records with a name, for the records that name them
  records: Record<string, RecordReference[]>;
  // The values of a field whose label has the text of the pill: the schemes of the thesaurus,
  // which the index names by their id
  values: Record<string, string[]>;
};

/** How other records name a record: by its own identifier, or by an address of it elsewhere */
export type RecordReference = {
  // The id of the record in its index, as a way to it names it: `place:GLOB2_894`
  id: string;
  // `GLOB2_894` of it
  localId: string;
  // The other identifiers of the record, such as `http://sws.geonames.org/1642911`
  identifiers: string[];
};

export const nothingResolved: ResolvedQuery = { concepts: {}, names: {}, records: {}, values: {} };
