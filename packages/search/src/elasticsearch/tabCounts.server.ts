import { createServerFn } from '@tanstack/react-start';
import elastic from './client.server';
import countTabs from './countTabs';
import { GlobaliseSearchStateSchema } from './elastic.server';

/** The number of results of a search on every tab (countTabs.ts) */
const tabCounts = createServerFn({ method: 'POST' })
  .validator(GlobaliseSearchStateSchema)
  .handler(({ data }) => countTabs(elastic, data));

export default tabCounts;
