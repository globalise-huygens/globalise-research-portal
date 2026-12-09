import { openLog, type LogOptions, type LogTable } from './logStore.server.ts';

export { toMinute } from './logStore.server.ts';

/** What is kept of a search: nothing that says who searched (DECISIONS.md, decision 320) */
export type QueryLogEntry = {
  // The text of the search bar
  query: string;
  // The tab whose results were shown, and how many it had
  tab: string;
  results: number;
  // Whether a filter of the tab was on, not which: the number of results is that with the filters
  filtered: boolean;
};

export type QueryLogOptions = LogOptions;

export type QueryLog = {
  add: (entry: QueryLogEntry) => void;
  flush: () => Promise<void>;
  close: () => Promise<void>;
};

export const maxQueryLength = 500;

// `filtered` is 1 or 0, and null in the entries from before it was kept
const searchQueries: LogTable = {
  name: 'search_queries',
  columns: { query: 'text not null', tab: 'text not null', results: 'integer not null', filtered: 'integer' },
  title: 'query log',
};

/**
 * The log of the searches, in a SQLite database that the processes of all replicas write to at
 * the same time (logStore.server.ts). A search never waits for its log. The database is opened
 * at the first entry, and tried again a minute after it could not be.
 */
export function openQueryLog(path: string, options: QueryLogOptions = {}): QueryLog {
  const { now = () => new Date() } = options;
  const log = openLog(path, searchQueries, options);
  return {
    add: ({ query, tab, results, filtered }) => log.add([
      { time: now(), values: [query.slice(0, maxQueryLength), tab, results, filtered ? 1 : 0] },
    ]),
    flush: log.flush,
    close: log.close,
  };
}
