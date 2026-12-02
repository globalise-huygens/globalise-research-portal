import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findDutchLabels } from './dutchLabels.server';

const record = (labels: Record<string, string>) => ({
  ok: true,
  json: () => Promise.resolve({ prefLabel: Object.entries(labels).map(([language, value]) => ({ '@language': language, '@value': value })) }),
});

describe(findDutchLabels.name, () => {
  const fetch = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetch);
    fetch.mockReset();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('reads the Dutch preferred label from the record of the concept, and keeps it', async () => {
    fetch.mockResolvedValue(record({ en: 'merchant', nl: 'koopman' }));

    expect(await findDutchLabels(['merchant-1'], 100)).toEqual(new Map([['merchant-1', 'koopman']]));
    expect(await findDutchLabels(['merchant-1'], 100)).toEqual(new Map([['merchant-1', 'koopman']]));

    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toMatch(/\/thesaurus:merchant-1$/);
    expect(fetch.mock.calls[0][1]).toMatchObject({ headers: { accept: 'application/json' } });
  });

  it('has no label for a concept without a Dutch one', async () => {
    fetch.mockResolvedValue(record({ en: 'rank' }));

    expect(await findDutchLabels(['rank-1'], 100)).toEqual(new Map());
  });

  it('does not ask again right after a record could not be read, and asks again later', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    fetch.mockResolvedValueOnce({ ok: false, status: 503 }).mockResolvedValue(record({ nl: 'schipper' }));

    expect(await findDutchLabels(['skipper-1'], 100)).toEqual(new Map());
    expect(await findDutchLabels(['skipper-1'], 100)).toEqual(new Map());
    expect(fetch).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(11 * 60 * 1000);
    expect(await findDutchLabels(['skipper-1'], 100)).toEqual(new Map([['skipper-1', 'schipper']]));
  });

  it('does not wait longer than asked for a slow record, and has its label the next time', async () => {
    let answer: (value: unknown) => void = () => undefined;
    fetch.mockReturnValue(new Promise((resolve) => { answer = resolve; }));

    expect(await findDutchLabels(['slow-1'], 20)).toEqual(new Map());

    answer(record({ nl: 'traag' }));
    expect(await findDutchLabels(['slow-1'], 20)).toEqual(new Map([['slow-1', 'traag']]));
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('does not let an id change the address that is asked', async () => {
    fetch.mockResolvedValue({ ok: false, status: 404 });

    await findDutchLabels(['../../robots.txt?x=1'], 100);

    expect(fetch.mock.calls[0][0]).toMatch(/thesaurus:\.\.%2F\.\.%2Frobots\.txt%3Fx%3D1$/);
  });
});
