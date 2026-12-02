import { isLanguageValue } from '@globalise/common';
import { thesaurusBase } from '@globalise/common/uri';
import { createTimedCache, oneHour } from '../elasticsearch/timedCache';

const kept = createTimedCache({ maxAge: 24 * oneHour, maxEntries: 20000, maxKeyLength: 100 });
// A record that could not be read is not asked for again for ten minutes. The server answers a
// concept without a record and a request it refuses in the same way, so neither is kept for long,
// and while the server is down not every request asks it again
const failedAt = new Map<string, number>();
const retryAfter = oneHour / 6;
const maxFailed = 20000;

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
  const labels = await Promise.all(uuids.map((uuid) => Promise.race([findDutchLabel(uuid), tooLate])));
  return new Map(uuids.flatMap((uuid, position) => (labels[position] ? [[uuid, labels[position]] as const] : [])));
}

async function findDutchLabel(uuid: string): Promise<string | undefined> {
  if (Date.now() - (failedAt.get(uuid) ?? -retryAfter) < retryAfter) {
    return undefined;
  }
  try {
    return await kept(uuid, () => fetchDutchLabel(uuid));
  } catch {
    if (failedAt.size >= maxFailed) {
      failedAt.clear();
    }
    failedAt.set(uuid, Date.now());
    return undefined;
  }
}

async function fetchDutchLabel(uuid: string): Promise<string | undefined> {
  const response = await fetch(`${thesaurusBase}${encodeURIComponent(uuid)}`, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(requestTimeout),
  });
  if (!response.ok) {
    throw new Error(`The record of concept ${uuid} could not be read: ${response.status}`);
  }
  const { prefLabel = [] } = await response.json() as { prefLabel?: unknown[] };
  return prefLabel.filter(isLanguageValue).find((label) => label['@language'] === 'nl')?.['@value'];
}
