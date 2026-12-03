import { getQuery } from '@knaw-huc/searchfield';
import { fieldRegistry } from '../fields/fieldRegistry';

/**
 * A query with one more part, which the results have to fit as well. Alternatives are put between
 * brackets first: in `peper OR nagelen place:Batavia` the place would only go with the last of them.
 */
export function addToQuery(query: string | undefined, part: string): string {
  const written = query?.trim() ?? '';
  if (!written) {
    return part;
  }
  const isAlternatives = getQuery(written, { fields: fieldRegistry }).query?.type === 'or';
  return `${isAlternatives ? `(${written})` : written} ${part}`;
}
