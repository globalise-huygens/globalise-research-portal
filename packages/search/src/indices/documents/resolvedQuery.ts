/** The concepts of a concept pill: those that match its value, and those with their narrower concepts */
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
};

export const nothingResolved: ResolvedQuery = { concepts: {}, names: {} };
