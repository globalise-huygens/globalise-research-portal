import { describe, expect, it } from 'vitest';
import { cachePromise } from './cachePromise';

describe(cachePromise.name, () => {
  it('creates a promise once per key', async () => {
    const cache = new Map<string, Promise<number>>();
    let created = 0;
    const create = () => Promise.resolve(++created);

    const values = [await cachePromise(cache, 'a', create), await cachePromise(cache, 'a', create)];

    expect(values).toEqual([1, 1]);
  });

  it('shares a pending promise', () => {
    const cache = new Map<string, Promise<number>>();
    const create = () => new Promise<number>(() => undefined);

    expect(cachePromise(cache, 'a', create)).toBe(cachePromise(cache, 'a', create));
  });

  it('tries again after a failure', async () => {
    const cache = new Map<string, Promise<number>>();
    const fail = () => Promise.reject(new Error('timeout'));

    await expect(cachePromise(cache, 'a', fail)).rejects.toThrow('timeout');

    await expect(cachePromise(cache, 'a', () => Promise.resolve(1))).resolves.toBe(1);
  });
});
