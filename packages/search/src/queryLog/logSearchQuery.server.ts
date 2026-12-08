import { z } from 'zod';
import { createServerFn } from '@tanstack/react-start';
import { indexKeys } from '../indices';
import { openQueryLog, type QueryLog } from './queryLogStore.server';

const QueryLogEntrySchema = z.object({
  query: z.string().trim().min(1),
  tab: z.enum(indexKeys),
  results: z.number().int().min(0),
});

const logPathEnvKey = 'SEARCH_LOG_DB';

// Opened at the first search; undefined when there is no log, or it can't be opened
let queryLog: QueryLog | undefined | null = null;

function getQueryLog(): QueryLog | undefined {
  if (queryLog === null) {
    const path = process.env[logPathEnvKey];
    try {
      queryLog = path ? openQueryLog(path) : undefined;
    } catch (error) {
      console.error(`The query log ${path} can't be opened, so searches are not logged:`, error);
      queryLog = undefined;
    }
  }
  return queryLog;
}

/**
 * Keeps a search in the query log (queryLogStore.server.ts): the query, the tab and its number
 * of results. Without SEARCH_LOG_DB, as in development and the tests, nothing is kept.
 */
const logSearchQuery = createServerFn({ method: 'POST' })
  .validator(QueryLogEntrySchema)
  .handler(({ data }) => {
    getQueryLog()?.add(data);
  });

export default logSearchQuery;
