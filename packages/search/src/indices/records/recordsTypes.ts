import type { DocumentIndexModel } from '../indexTypes';

/** A record of an object index as a search result: a person, place, ship, … */
export type RecordSearchResult = DocumentIndexModel & {
  // Its other names and spellings
  names: string[];
  // What the reference data says about it: the definition of a concept
  description?: string;
};

/** What the object indexes have in common (reference-data-pipeline, data/paths) */
export type ElasticRecord = {
  // The address of the record, which opens its object card
  id?: string;
  label?: string;
  title?: string[];
  // Filled for concepts only: their definition and example
  description?: string[];
};
