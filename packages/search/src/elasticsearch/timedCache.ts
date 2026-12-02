export type TimedCacheOptions = {
  // How long an answer is kept, in milliseconds
  maxAge: number;
  maxEntries: number;
  // An answer for a longer key is not kept: a text that long is not asked for twice
  maxKeyLength: number;
};

/**
 * Keeps the answers of lookups for a while, by key: the indexes change, but not often. A failed
 * lookup is not kept, so the next call tries again.
 */
export function createTimedCache({ maxAge, maxEntries, maxKeyLength }: TimedCacheOptions) {
  const cache = new Map<string, { answer: Promise<unknown>; at: number }>();

  return function cached<T>(key: string, lookup: () => Promise<T>): Promise<T> {
    const kept = cache.get(key);
    if (kept && Date.now() - kept.at < maxAge) {
      return kept.answer as Promise<T>;
    }
    const answer = lookup();
    if (key.length <= maxKeyLength) {
      if (cache.size >= maxEntries) {
        cache.clear();
      }
      cache.set(key, { answer, at: Date.now() });
      void answer.catch(() => cache.delete(key));
    }
    return answer;
  };
}

export const oneHour = 60 * 60 * 1000;
