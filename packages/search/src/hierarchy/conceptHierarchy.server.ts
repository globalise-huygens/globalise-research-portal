import { createConceptHierarchy, type ConceptHierarchy } from './conceptHierarchy';
import type { ConceptHierarchyFile } from './thesaurusRecords';

let loaded: Promise<ConceptHierarchy> | undefined;

/**
 * The hierarchy of the thesaurus, read once from the hierarchy file. The file is read as text and
 * only when it is asked for: it is large, and no part of the page in the browser.
 */
export function getConceptHierarchy(): Promise<ConceptHierarchy> {
  loaded ??= import('../data/conceptHierarchy.json?raw')
    .then(({ default: text }) => createConceptHierarchy(JSON.parse(text) as ConceptHierarchyFile));
  return loaded;
}
