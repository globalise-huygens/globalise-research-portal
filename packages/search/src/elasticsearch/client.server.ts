import { Client } from '@elastic/elasticsearch';
import { readConfig } from '@globalise/common/config';

const elastic = new Client({
  node: readConfig().elasticsearchUrl,
  headers: { 'accept-encoding': 'gzip' },
});

export default elastic;
