import { setTimeout as wait } from 'node:timers/promises';
import { expect, test as it } from '@playwright/test';
import { readHar } from './har/readHar.ts';
import { replayRequest } from './har/replayRequest.ts';

const describe = it.describe;

describe('runHar', () => {
  it('runs e2e.har', async () => {
    const requests = readHar('har/e2e.har');
    const runDelays = [0, 500];

    const replays = runDelays.map((delay) => requests.map(async (request) => {
      await wait(delay);
      return replayRequest(request);
    }));
    const replayed = await Promise.all(replays.flat());
    const failed = replayed.filter(({ status }) => status !== 200);

    expect(replayed.length).toBeGreaterThan(0);
    expect(failed).toEqual([]);
  });
});
