import { Client } from '@elastic/elasticsearch';

const url = 'https://search.globalise.nl';

const elastic = new Client({
  node: url,
  headers: { 'accept-encoding': 'gzip' },
  // The search server takes a request of 1 MB at most. A search with many values (the concepts
  // below a broad one, the labels of a page of facets) is sent zipped, which is a third of its size
  compression: true,
});

export default elastic;
