import { DatabaseSync } from 'node:sqlite';

/** What is kept of a search: nothing that says who searched (DECISIONS.md, decision 320) */
export type QueryLogEntry = {
  // The text of the search bar
  query: string;
  // The tab whose results were shown, and how many it had
  tab: string;
  results: number;
};

export type QueryLogOptions = {
  // Entries above this number in one minute are dropped: the server function is public
  maxPerMinute?: number;
  // Above this size the database takes no more entries
  maxBytes?: number;
  // Entries are deleted after this many months
  keepMonths?: number;
  now?: () => Date;
};

export type QueryLog = {
  add: (entry: QueryLogEntry) => void;
  close: () => void;
};

export const maxQueryLength = 500;

const minute = 60_000;
const day = 24 * 60 * minute;

const schema = `
  create table if not exists search_queries (
    id      integer primary key,
    time    text    not null,
    query   text    not null,
    tab     text    not null,
    results integer not null
  );
  create index if not exists search_queries_time on search_queries (time);
`;

/**
 * The log of the searches, in a SQLite database that the processes of all replicas write to at
 * the same time. In WAL mode a writer waits for another at most a second, then drops its entry:
 * the search never waits for its log.
 */
export function openQueryLog(path: string, {
  maxPerMinute = 120, maxBytes = 1024 ** 3, keepMonths = 12, now = () => new Date(),
}: QueryLogOptions = {}): QueryLog {
  const database = new DatabaseSync(path, { timeout: 1000 });
  database.exec('pragma journal_mode = wal; pragma synchronous = normal;');
  const pageSize = database.prepare('pragma page_size').get()!.page_size as number;
  database.exec(`pragma max_page_count = ${Math.ceil(maxBytes / pageSize)};`);
  database.exec(schema);

  const insert = database.prepare('insert into search_queries (time, query, tab, results) values (?, ?, ?, ?)');
  const deleteBefore = database.prepare('delete from search_queries where time < ?');

  let minuteStart = 0;
  let inMinute = 0;
  let lastCleanup = 0;

  const isWithinRate = (time: number) => {
    if (time - minuteStart >= minute) {
      minuteStart = time;
      inMinute = 0;
    }
    inMinute++;
    return inMinute <= maxPerMinute;
  };

  // Once a day per process: deleting the same old entries twice is harmless
  const cleanUp = (time: Date) => {
    if (time.getTime() - lastCleanup >= day) {
      lastCleanup = time.getTime();
      deleteBefore.run(toMinute(monthsBefore(time, keepMonths)));
    }
  };

  return {
    add({ query, tab, results }) {
      const time = now();
      if (!isWithinRate(time.getTime())) {
        return;
      }
      // A log that can't be written to (busy, full, or a disk problem) loses the entry, not the search
      try {
        insert.run(toMinute(time), query.slice(0, maxQueryLength), tab, results);
        cleanUp(time);
      } catch (error) {
        console.warn('Could not write to the query log:', error instanceof Error ? error.message : error);
      }
    },
    close: () => database.close(),
  };
}

// The time to the minute, in UTC: enough to see when a query was searched, not who searched it
export function toMinute(time: Date): string {
  return time.toISOString().slice(0, 16);
}

function monthsBefore(time: Date, months: number): Date {
  const before = new Date(time);
  before.setUTCMonth(before.getUTCMonth() - months);
  return before;
}

