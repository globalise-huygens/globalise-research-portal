import type { DocumentIndexModel } from '../indexTypes';

/** A record of an object index as a search result: a person, place, ship, … */
export type RecordSearchResult = DocumentIndexModel;

/** What the object indexes have in common (reference-data-pipeline, data/paths) */
export type ElasticRecord = {
  // The address of the record, which opens its object card
  id?: string;
  label?: string;
  title?: string[];
  // The bounds of when the record is known: every earliest and latest start, and every end
  dateBegin?: string[];
  dateEnd?: string[];
  // The fields of its own type, such as `personOccupation`: ids of concepts and places
  [field: string]: unknown;
};
