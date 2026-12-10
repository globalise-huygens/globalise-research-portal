import { Client } from '@elastic/elasticsearch';

const url = process.env.GLOBALISE_ELASTICSEARCH_URL ?? 'https://search.globalise.nl';

const elastic = new Client({
  node: url,
  headers: { 'accept-encoding': 'gzip' },
});

export default elastic;
