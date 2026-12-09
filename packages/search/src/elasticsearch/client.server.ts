import { Client } from '@elastic/elasticsearch';
import SizedConnection from './sizedConnection.server';

const url = 'https://search.globalise.nl';

const elastic = new Client({
  node: url,
  headers: { 'accept-encoding': 'gzip' },
  // The search server takes a small request only (requestSize.server.ts). A search with many
  // values (the concepts below a broad one, the labels of a page of facets) is sent zipped, which
  // is a third of its size, and a request that is still too large is not sent (`SizedConnection`)
  compression: true,
  Connection: SizedConnection,
  // The page stops waiting after ten seconds (queries/withinTimeLimit.ts), so the server does
  // too: the client would wait thirty seconds for an answer, and ask three more times
  requestTimeout: 10_000,
  maxRetries: 1,
});

export default elastic;
