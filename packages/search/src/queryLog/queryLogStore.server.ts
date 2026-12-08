import { openLog, openLogWhenPossible, type Log, type LogOptions, type LogTable } from './logStore.server.ts';

export { toMinute } from './logStore.server.ts';

/** What is kept of a search: nothing that says who searched (DECISIONS.md, decision 320) */
export type QueryLogEntry = {
  // The text of the search bar
  query: string;
  // The tab whose results were shown, and how many it had
  tab: string;
  results: number;
};

export type QueryLogOptions = LogOptions;

export type QueryLog = {
  add: (entry: QueryLogEntry) => void;
  close: () => void;
};

export const maxQueryLength = 500;

const searchQueries: LogTable = {
  name: 'search_queries',
  columns: { query: 'text not null', tab: 'text not null', results: 'integer not null' },
  title: 'query log',
};

function toQueryLog(log: Log, { now = () => new Date() }: QueryLogOptions): QueryLog {
  return {
    add: ({ query, tab, results }) => log.add([{ time: now(), values: [query.slice(0, maxQueryLength), tab, results] }]),
    close: log.close,
  };
}

/**
 * The log of the searches, in a SQLite database that the processes of all replicas write to at
 * the same time (logStore.server.ts). A search never waits for its log.
 */
export function openQueryLog(path: string, options: QueryLogOptions = {}): QueryLog {
  return toQueryLog(openLog(path, searchQueries, options), options);
}

/** The query log of `path`, opened at its first entry, and tried again a minute after it could not be */
export function openQueryLogWhenPossible(path: string, options: QueryLogOptions = {}): QueryLog {
  return toQueryLog(openLogWhenPossible(path, searchQueries, options), options);
}
