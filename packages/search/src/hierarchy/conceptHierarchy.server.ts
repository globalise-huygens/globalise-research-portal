import { createConceptHierarchy, type ConceptHierarchy } from './conceptHierarchy';
import type { ConceptHierarchyFile } from './thesaurusRecords';

let loaded: Promise<ConceptHierarchy> | undefined;

/**
 * The hierarchy of the thesaurus, read once from the hierarchy file. The file is read as text and
 * only when it is asked for: it is large, and the page in the browser never asks for it. When it
 * can't be read, the next call tries again.
 */
export function getConceptHierarchy(): Promise<ConceptHierarchy> {
  loaded ??= import('../data/conceptHierarchy.json?raw')
    .then(({ default: text }) => createConceptHierarchy(JSON.parse(text) as ConceptHierarchyFile))
    .catch((error: unknown) => {
      loaded = undefined;
      throw error;
    });
  return loaded;
}
