import { DatabaseSync } from 'node:sqlite';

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

// How long a writer waits for another, in ms. Writing is synchronous: while it waits, the process
// answers no other request, so it rather loses an entry than wait long
const busyTimeout = 50;

const minute = 60_000;
const day = 24 * 60 * minute;

// `filtered` is 1 or 0, and null in the entries from before it was kept
const schema = `
  create table if not exists search_queries (
    id       integer primary key,
    time     text    not null,
    query    text    not null,
    tab      text    not null,
    results  integer not null,
    filtered integer
  );
  create index if not exists search_queries_time on search_queries (time);
`;

const warn = (message: string, error: unknown) => console.warn(message, error instanceof Error ? error.message : error);

// A log that was made before `filtered` was kept gets the column
function addFiltered(database: DatabaseSync) {
  const hasFiltered = () =>
    database.prepare("select 1 from pragma_table_info('search_queries') where name = 'filtered'").get() !== undefined;
  if (hasFiltered()) {
    return;
  }
  try {
    database.exec('alter table search_queries add column filtered integer');
  } catch (error) {
    // Another replica may have added it in the meantime
    if (!hasFiltered()) {
      throw error;
    }
  }
}

// A database that can't be set up is closed again: it is opened anew at the next try
function openDatabase(path: string, maxBytes: number): DatabaseSync {
  const database = new DatabaseSync(path, { timeout: busyTimeout });
  try {
    database.exec('pragma journal_mode = wal; pragma synchronous = normal;');
    const pageSize = database.prepare('pragma page_size').get()!.page_size as number;
    database.exec(`pragma max_page_count = ${Math.ceil(maxBytes / pageSize)};`);
    database.exec(schema);
    addFiltered(database);
    return database;
  } catch (error) {
    database.close();
    throw error;
  }
}

/**
 * The log of the searches, in a SQLite database that the processes of all replicas write to at
 * the same time. In WAL mode a writer waits for another for a moment (`busyTimeout`), then drops
 * its entry: the search never waits for its log.
 */
export function openQueryLog(path: string, {
  maxPerMinute = 120, maxBytes = 1024 ** 3, keepMonths = 12, now = () => new Date(),
}: QueryLogOptions = {}): QueryLog {
  const database = openDatabase(path, maxBytes);
  const insert = database.prepare('insert into search_queries (time, query, tab, results, filtered) values (?, ?, ?, ?, ?)');
  const deleteBefore = database.prepare('delete from search_queries where time < ?');

  let minuteStart = 0;
  let inMinute = 0;
  let nextCleanup = 0;

  // Said at the first entry after the minute: the log itself does not show what is not in it
  const sayDropped = () => {
    if (inMinute > maxPerMinute) {
      console.warn(`The query log takes ${maxPerMinute} entries a minute. Dropped in the minute from `
        + `${toMinute(new Date(minuteStart))}: ${inMinute - maxPerMinute}`);
    }
  };

  const isWithinRate = (time: number) => {
    if (time - minuteStart >= minute) {
      sayDropped();
      minuteStart = time;
      inMinute = 0;
    }
    inMinute++;
    return inMinute <= maxPerMinute;
  };

  // Once a day per process: deleting the same old entries twice is harmless. Apart from the
  // writing of an entry, and before it: a full database only gets room again by deleting. What
  // fails is tried again after a minute, not at every entry, as a busy database is waited for
  const cleanUp = (time: Date) => {
    if (time.getTime() < nextCleanup) {
      return;
    }
    try {
      deleteBefore.run(toMinute(monthsBefore(time, keepMonths)));
      nextCleanup = time.getTime() + day;
    } catch (error) {
      nextCleanup = time.getTime() + minute;
      warn('Could not delete the old entries of the query log:', error);
    }
  };

  return {
    add({ query, tab, results, filtered }) {
      const time = now();
      if (!isWithinRate(time.getTime())) {
        return;
      }
      cleanUp(time);
      // A log that can't be written to (busy, full, or a disk problem) loses the entry, not the search
      try {
        insert.run(toMinute(time), query.slice(0, maxQueryLength), tab, results, filtered ? 1 : 0);
      } catch (error) {
        warn('Could not write to the query log:', error);
      }
    },
    close: () => database.close(),
  };
}

/**
 * The query log of `path`, opened at its first entry. A log that can't be opened loses its
 * entries until it can be: that is tried again after a minute. So a folder that the app could
 * not write to at first does not need a restart. And a new file is not lost to the replica
 * that could not switch it to WAL mode because another replica was just doing that: SQLite
 * says at once that the database is locked then, without waiting as it does for a write.
 */
export function openQueryLogWhenPossible(path: string, options: QueryLogOptions = {}): QueryLog {
  const { now = () => new Date() } = options;
  let queryLog: QueryLog | undefined;
  let nextTry = 0;

  const open = (time: number) => {
    try {
      queryLog = openQueryLog(path, options);
    } catch (error) {
      nextTry = time + minute;
      console.error(`The query log ${path} can't be opened, so searches are not logged for now:`, error);
    }
  };

  return {
    add(entry) {
      const time = now().getTime();
      if (!queryLog && time >= nextTry) {
        open(time);
      }
      queryLog?.add(entry);
    },
    close: () => queryLog?.close(),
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

