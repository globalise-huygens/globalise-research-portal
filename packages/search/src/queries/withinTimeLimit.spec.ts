import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { noAnswerMessage, searchTooSlowMessage } from '../elasticsearch/searchMessages';
import { timeLimit, withinTimeLimit } from './withinTimeLimit';

// A request that answers when its signal stops it, as `fetch` does
const neverAnswers = (signal: AbortSignal) => new Promise<never>((_resolve, reject) => {
  signal.addEventListener('abort', () => reject(new DOMException('The request was stopped', 'AbortError')));
});

const failsAfter = (ms: number) => () => new Promise<never>((_resolve, reject) => {
  setTimeout(() => reject(new Error('Failed to fetch')), ms);
});

describe(withinTimeLimit.name, () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('gives the answer', async () => {
    await expect(withinTimeLimit(() => Promise.resolve('answer'))).resolves.toBe('answer');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('stops a request without an answer after ten seconds, with a message for the user', async () => {
    const ask = vi.fn(neverAnswers);
    const answer = withinTimeLimit(ask);
    const settled = vi.fn();
    answer.catch(settled);

    await vi.advanceTimersByTimeAsync(timeLimit - 1);
    expect(settled).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1);
    await expect(answer).rejects.toThrow(noAnswerMessage);
    // It takes as long the next time: it is not asked again
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('asks again by itself after a failure, a second later', async () => {
    const ask = vi.fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('Failed to fetch'))
      .mockResolvedValueOnce('answer');
    const answer = withinTimeLimit(ask);

    await vi.advanceTimersByTimeAsync(999);
    expect(ask).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    await expect(answer).resolves.toBe('answer');
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('fails with the error of the request when it has failed three times', async () => {
    const ask = vi.fn(() => Promise.reject(new Error('Failed to fetch')));
    const answer = withinTimeLimit(ask);
    answer.catch(vi.fn());

    await vi.advanceTimersByTimeAsync(2000);

    await expect(answer).rejects.toThrow('Failed to fetch');
    expect(ask).toHaveBeenCalledTimes(3);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not ask again for a search that the server stopped: that is its answer', async () => {
    const ask = vi.fn(() => Promise.reject(new Error(searchTooSlowMessage)));

    await expect(withinTimeLimit(ask)).rejects.toThrow(searchTooSlowMessage);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('has one time limit for a request and its retries: slow failures end at ten seconds too', async () => {
    const ask = vi.fn(failsAfter(4500));
    const answer = withinTimeLimit(ask);
    const settled = vi.fn();
    answer.catch(settled);

    // Fails at 4.5 s, is asked again at 5.5 s, and that would fail at 10 s
    await vi.advanceTimersByTimeAsync(timeLimit - 1);
    expect(settled).not.toHaveBeenCalled();
    expect(ask).toHaveBeenCalledTimes(2);

    await vi.advanceTimersByTimeAsync(1);
    await expect(answer).rejects.toThrow(noAnswerMessage);
  });

  it('does not wait for a retry beyond the time limit', async () => {
    const ask = vi.fn(failsAfter(9500));
    const answer = withinTimeLimit(ask);
    answer.catch(vi.fn());

    // Fails at 9.5 s; the retry would be at 10.5 s
    await vi.advanceTimersByTimeAsync(timeLimit);

    await expect(answer).rejects.toThrow(noAnswerMessage);
  });

  it('stops a request whose answer is no longer wanted, and does not ask again', async () => {
    const query = new AbortController();
    const ask = vi.fn(neverAnswers);
    const answer = withinTimeLimit(ask, query.signal);
    answer.catch(vi.fn());

    query.abort(new Error('Cancelled'));

    await expect(answer).rejects.toThrow('Cancelled');
    expect(ask.mock.calls[0][0].aborted).toBe(true);
    await vi.advanceTimersByTimeAsync(timeLimit);
    expect(ask).toHaveBeenCalledTimes(1);
  });
});
