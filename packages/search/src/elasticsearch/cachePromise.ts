/**
 * Caches a pending or resolved promise by its key. A rejected promise is forgotten,
 * so the next call tries again instead of failing forever.
 */
export function cachePromise<T>(cache: Map<string, Promise<T>>, key: string, create: () => Promise<T>): Promise<T> {
  const cached = cache.get(key);
  if (cached) {
    return cached;
  }
  const created = create();
  cache.set(key, created);
  void created.catch(() => cache.delete(key));
  return created;
}
