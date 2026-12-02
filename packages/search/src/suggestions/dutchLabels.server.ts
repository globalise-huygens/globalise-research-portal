import { thesaurusBase } from '@globalise/common/uri';
import { createTimedCache, oneHour } from '../elasticsearch/timedCache';

type LanguageString = {
  '@language'?: string;
  '@value'?: string;
};

const kept = createTimedCache({ maxAge: 24 * oneHour, maxEntries: 20000, maxKeyLength: 100 });

// A record that takes longer is not waited for
const requestTimeout = 2000;

/**
 * The preferred Dutch label of each concept, by its id in the thesaurus. The search index has the
 * English one in `label` and every other label in `title`, without their languages; the record of
 * the concept, which the concept card also reads, has them (DECISIONS.md, task 5).
 *
 * The suggestions are not held up for this: what has not come within `patience` milliseconds is
 * left out, and is there the next time.
 */
export async function findDutchLabels(uuids: readonly string[], patience: number): Promise<Map<string, string>> {
  const tooLate = new Promise<undefined>((resolve) => { setTimeout(resolve, patience); });
  const labels = await Promise.all(uuids.map((uuid) =>
    Promise.race([kept(uuid, () => fetchDutchLabel(uuid)).catch(() => undefined), tooLate])));
  return new Map(uuids.flatMap((uuid, position) => (labels[position] ? [[uuid, labels[position]] as const] : [])));
}

async function fetchDutchLabel(uuid: string): Promise<string | undefined> {
  const response = await fetch(`${thesaurusBase}${uuid}`, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(requestTimeout),
  });
  if (!response.ok) {
    // A concept without a record has no Dutch label; that answer is kept too
    return undefined;
  }
  const { prefLabel = [] } = await response.json() as { prefLabel?: LanguageString[] };
  return prefLabel.find((label) => label['@language'] === 'nl')?.['@value'];
}
