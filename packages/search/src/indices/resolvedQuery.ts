/** The concepts of a concept pill: those that match its value, and those with their narrower concepts */
export type ResolvedConcepts = {
  ids: string[];
  withNarrower: string[];
  // For a tab with records: what each field of the tab that is searched holds of these concepts,
  // as it holds them. A broad concept has thousands of concepts below it, a field a few of them
  held?: Record<string, string[]>;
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
};

/** How other records name a record: by its own identifier, or by an address of it elsewhere */
export type RecordReference = {
  // `GLOB2_894` of `place:GLOB2_894`
  localId: string;
  // The other identifiers of the record, such as `http://sws.geonames.org/1642911`
  identifiers: string[];
};

export const nothingResolved: ResolvedQuery = { concepts: {}, names: {}, records: {} };
