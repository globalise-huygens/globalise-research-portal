import { z } from 'zod';
import { createServerFn } from '@tanstack/react-start';
import { indexKeys } from '../indices';
import { openQueryLogWhenPossible, type QueryLog } from './queryLogStore.server';

const QueryLogEntrySchema = z.object({
  query: z.string().trim().min(1),
  tab: z.enum(indexKeys),
  results: z.number().int().min(0),
  filtered: z.boolean(),
});

const logPathEnvKey = 'SEARCH_LOG_DB';

// Made at the first search; undefined when there is no log
let queryLog: QueryLog | undefined;

function getQueryLog(): QueryLog | undefined {
  const path = process.env[logPathEnvKey];
  if (path) {
    queryLog ??= openQueryLogWhenPossible(path);
  }
  return queryLog;
}

/**
 * Keeps a search in the query log (queryLogStore.server.ts): the query, the tab, its number of
 * results and whether a filter was on. Without SEARCH_LOG_DB, as in development and the tests,
 * nothing is kept.
 */
const logSearchQuery = createServerFn({ method: 'POST' })
  .validator(QueryLogEntrySchema)
  .handler(({ data }) => {
    getQueryLog()?.add(data);
  });

export default logSearchQuery;
