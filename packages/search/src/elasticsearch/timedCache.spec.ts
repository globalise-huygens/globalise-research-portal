import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTimedCache } from './timedCache';

describe(createTimedCache.name, () => {
  afterEach(() => vi.useRealTimers());

  const options = { maxAge: 1000, maxEntries: 2, maxKeyLength: 5 };

  it('keeps an answer by its key, and asks again when it is too old', async () => {
    vi.useFakeTimers();
    const cached = createTimedCache(options);
    const lookup = vi.fn(() => Promise.resolve('answer'));

    await cached('key', lookup);
    await cached('key', lookup);
    expect(lookup).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1001);
    await cached('key', lookup);
    expect(lookup).toHaveBeenCalledTimes(2);
  });

  it('does not keep a failed lookup', async () => {
    const cached = createTimedCache(options);
    const lookup = vi.fn()
      .mockRejectedValueOnce(new Error('down'))
      .mockResolvedValueOnce('answer');

    await expect(cached('key', lookup)).rejects.toThrow('down');
    await expect(cached('key', lookup)).resolves.toBe('answer');
  });

  it('gives an answer that is turned down, and asks again the next time', async () => {
    const cached = createTimedCache(options);
    const lookup = vi.fn()
      .mockResolvedValueOnce('partial')
      .mockResolvedValue('whole');
    const isWhole = (answer: string) => answer === 'whole';

    await expect(cached('key', lookup, isWhole)).resolves.toBe('partial');
    await expect(cached('key', lookup, isWhole)).resolves.toBe('whole');
    await expect(cached('key', lookup, isWhole)).resolves.toBe('whole');
    expect(lookup).toHaveBeenCalledTimes(2);
  });

  it('does not keep an answer for a key that is too long', async () => {
    const cached = createTimedCache(options);
    const lookup = vi.fn(() => Promise.resolve('answer'));

    await cached('longer', lookup);
    await cached('longer', lookup);

    expect(lookup).toHaveBeenCalledTimes(2);
  });

  it('starts again when it is full', async () => {
    const cached = createTimedCache(options);
    const lookup = vi.fn(() => Promise.resolve('answer'));

    await cached('a', lookup);
    await cached('b', lookup);
    await cached('c', lookup);
    await cached('a', lookup);

    expect(lookup).toHaveBeenCalledTimes(4);
  });
});
