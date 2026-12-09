import {
  type ConnectionRequestOptions, type ConnectionRequestOptionsAsStream, type ConnectionRequestParams,
  type ConnectionRequestResponse, type ConnectionRequestResponseAsStream, UndiciConnection,
} from '@elastic/elasticsearch';
import { maxRequestBytes, RequestTooLargeError } from './requestSize.server';

/**
 * The connection of the client to the search server, which does not send a request that is larger
 * than the server takes. The answer would be an error page of the server in front of the index,
 * which says nothing of what is the matter; this error says it, also to the user.
 */
export default class SizedConnection extends UndiciConnection {
  override request(params: ConnectionRequestParams, options: ConnectionRequestOptions): Promise<ConnectionRequestResponse>;
  override request(params: ConnectionRequestParams, options: ConnectionRequestOptionsAsStream): Promise<ConnectionRequestResponseAsStream>;
  override request(
    params: ConnectionRequestParams,
    options: ConnectionRequestOptions | ConnectionRequestOptionsAsStream,
  ): Promise<ConnectionRequestResponse | ConnectionRequestResponseAsStream> {
    const { body } = params;
    if ((typeof body === 'string' || Buffer.isBuffer(body)) && Buffer.byteLength(body) > maxRequestBytes) {
      return Promise.reject(new RequestTooLargeError());
    }
    return super.request(params, options);
  }
}
