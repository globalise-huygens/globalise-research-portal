export type TimedCacheOptions = {
  // How long an answer is kept, in milliseconds
  maxAge: number;
  maxEntries: number;
  // An answer for a longer key is not kept: a text that long is not asked for twice
  maxKeyLength: number;
};

/**
 * Keeps the answers of lookups for a while, by key: the indexes change, but not often. A failed
 * lookup is not kept, so the next call tries again. Nor is an answer that `isKept` turns down:
 * one that is worth giving now, but not for as long as an answer is kept.
 */
export function createTimedCache({ maxAge, maxEntries, maxKeyLength }: TimedCacheOptions) {
  const cache = new Map<string, { answer: Promise<unknown>; at: number }>();

  return function cached<T>(key: string, lookup: () => Promise<T>, isKept: (answer: T) => boolean = () => true): Promise<T> {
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
      // Only this answer: a later lookup may have taken its place
      const forget = () => cache.get(key)?.answer === answer && cache.delete(key);
      void answer.then((value) => isKept(value) || forget(), forget);
    }
    return answer;
  };
}

export const oneHour = 60 * 60 * 1000;
