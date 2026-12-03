import { handle, idBase } from '@globalise/common/uri';

// The records are moving from the first address to the second; the indexes hold either
const bases = [idBase, `https://id.globalise.nl/${handle}`];

/** The addresses that a concept can have in a field of a record, by its id in the thesaurus */
export function toConceptUris(conceptId: string): string[] {
  return bases.map((base) => `${base}/thesaurus:${conceptId}`);
}
