import { isLanguageValue, type LanguageValue } from '@globalise/common';
import { thesaurusBase } from '@globalise/common/uri';

/**
 * The preferred labels, with their languages, of a record of the thesaurus by its id: a concept, a
 * concept scheme or a collection. Read from the record itself, which the concept card also reads:
 * the search index has the labels without their languages, and no schemes or collections.
 */
export async function fetchPrefLabels(uuid: string, timeout: number): Promise<LanguageValue[]> {
  const response = await fetch(`${thesaurusBase}${encodeURIComponent(uuid)}`, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(timeout),
  });
  if (!response.ok) {
    throw new Error(`The record ${uuid} of the thesaurus could not be read: ${response.status}`);
  }
  const { prefLabel = [] } = await response.json() as { prefLabel?: unknown[] };
  return prefLabel.filter(isLanguageValue);
}
