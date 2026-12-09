import { randomBytes } from 'node:crypto';
import { Readable } from 'node:stream';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UndiciConnection } from '@elastic/elasticsearch';
import { maxRequestBytes, RequestTooLargeError } from './requestSize.server';
import { isSearchMessage, searchTooLargeMessage } from './searchMessages';
import SizedConnection from './sizedConnection.server';

describe(SizedConnection.name, () => {
  afterEach(() => vi.restoreAllMocks());

  const options = { requestId: 1, name: 'test', context: null };
  const answer = { statusCode: 200, headers: {}, body: Readable.from('{}') };
  const connect = () => new SizedConnection({ url: new URL('http://localhost:9200') });
  const post = (body: string | Buffer) => ({ method: 'POST', path: '/documents/_search', body });

  it('sends a request that the search server takes', async () => {
    const sent = vi.spyOn(UndiciConnection.prototype, 'request').mockResolvedValue(answer);

    expect(await connect().request(post(randomBytes(maxRequestBytes)), options)).toBe(answer);
    expect(sent).toHaveBeenCalledTimes(1);
  });

  it('does not send a request that is larger, and fails with a message for the user', async () => {
    const sent = vi.spyOn(UndiciConnection.prototype, 'request').mockResolvedValue(answer);

    const refused = connect().request(post(randomBytes(maxRequestBytes + 1)), options);

    await expect(refused).rejects.toThrow(RequestTooLargeError);
    await expect(refused).rejects.toThrow(searchTooLargeMessage);
    expect(isSearchMessage(await refused.catch((error: unknown) => error))).toBe(true);
    expect(sent).not.toHaveBeenCalled();
  });

  it('sends a request without a body', async () => {
    const sent = vi.spyOn(UndiciConnection.prototype, 'request').mockResolvedValue(answer);

    await connect().request({ method: 'GET', path: '/' }, options);

    expect(sent).toHaveBeenCalledTimes(1);
  });
});
