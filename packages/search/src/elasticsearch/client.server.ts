import { Client } from '@elastic/elasticsearch';

const url = 'https://search.globalise.nl';

const elastic = new Client({
  node: url,
  headers: { 'accept-encoding': 'gzip' },
  // The search server takes a request of 1 MB at most. A search with many values (the concepts
  // below a broad one, the labels of a page of facets) is sent zipped, which is a third of its size
  compression: true,
  // The page stops waiting after ten seconds (queries/withinTimeLimit.ts), so the server does
  // too: the client would wait thirty seconds for an answer, and ask three more times
  requestTimeout: 10_000,
  maxRetries: 1,
});

export default elastic;
