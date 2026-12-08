import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

/** What a log of the portal does with its database; the same for the query log and the MCP log */
export type LogOptions = {
  // Entries above this number in one minute are dropped: the logs can be written to by anyone
  maxPerMinute?: number;
  // Above this size the database takes no more entries
  maxBytes?: number;
  // Entries are deleted after this many months
  keepMonths?: number;
  now?: () => Date;
};

/**
 * A table of a log: its name, its columns apart from `id` and `time`, and what it is called in
 * messages. A column that a log from before does not have yet is added when it is opened: it
 * must be one that can be null, as its entries from before don't say
 */
export type LogTable = {
  name: string;
  columns: Record<string, string>;
  title: string;
};

/** An entry: its time, and the values of the other columns of the table, in their order */
export type LogRow = {
  time: Date;
  values: SQLInputValue[];
};

export type Log = {
  add: (rows: LogRow[]) => void;
  close: () => void;
};

// How long a writer waits for another, in ms. Writing is synchronous: while it waits, the process
// answers no other request, so it rather loses an entry than wait long
const busyTimeout = 50;

const minute = 60_000;
const day = 24 * 60 * minute;

const warn = (message: string, error: unknown) => console.warn(message, error instanceof Error ? error.message : error);

const schemaOf = ({ name, columns }: LogTable) => `
  create table if not exists ${name} (
    id   integer primary key,
    time text    not null,
    ${Object.entries(columns).map(([column, type]) => `${column} ${type}`).join(',\n    ')}
  );
  create index if not exists ${name}_time on ${name} (time);
`;

// A log that was made before a column was kept gets the column
function addMissingColumns(database: DatabaseSync, { name, columns }: LogTable) {
  const has = (column: string) =>
    database.prepare('select 1 from pragma_table_info(?) where name = ?').get(name, column) !== undefined;
  for (const [column, type] of Object.entries(columns)) {
    if (has(column)) {
      continue;
    }
    try {
      database.exec(`alter table ${name} add column ${column} ${type}`);
    } catch (error) {
      // Another replica may have added it in the meantime
      if (!has(column)) {
        throw error;
      }
    }
  }
}

// A database that can't be set up is closed again: it is opened anew at the next try
function openDatabase(path: string, table: LogTable, maxBytes: number): DatabaseSync {
  const database = new DatabaseSync(path, { timeout: busyTimeout });
  try {
    database.exec('pragma journal_mode = wal; pragma synchronous = normal;');
    const pageSize = database.prepare('pragma page_size').get()!.page_size as number;
    database.exec(`pragma max_page_count = ${Math.ceil(maxBytes / pageSize)};`);
    database.exec(schemaOf(table));
    addMissingColumns(database, table);
    return database;
  } catch (error) {
    database.close();
    throw error;
  }
}

/**
 * A log in a SQLite database that the processes of all replicas write to at the same time. In
 * WAL mode a writer waits for another for a moment (`busyTimeout`), then drops its entries: what
 * is logged never waits for its log. The entries of one `add` are written together, or not at all.
 */
export function openLog(path: string, table: LogTable, {
  maxPerMinute = 120, maxBytes = 1024 ** 3, keepMonths = 12, now = () => new Date(),
}: LogOptions = {}): Log {
  const database = openDatabase(path, table, maxBytes);
  const columns = Object.keys(table.columns);
  const insert = database.prepare(
    `insert into ${table.name} (time, ${columns.join(', ')}) values (?${', ?'.repeat(columns.length)})`,
  );
  const deleteBefore = database.prepare(`delete from ${table.name} where time < ?`);

  let minuteStart = 0;
  let inMinute = 0;
  let nextCleanup = 0;

  // Said at the first entry after the minute: the log itself does not show what is not in it
  const sayDropped = () => {
    if (inMinute > maxPerMinute) {
      console.warn(`The ${table.title} takes ${maxPerMinute} entries a minute. Dropped in the minute from `
        + `${toMinute(new Date(minuteStart))}: ${inMinute - maxPerMinute}`);
    }
  };

  // How many of `count` entries fit in this minute
  const withinRate = (time: number, count: number) => {
    if (time - minuteStart >= minute) {
      sayDropped();
      minuteStart = time;
      inMinute = 0;
    }
    const fitting = Math.max(0, Math.min(count, maxPerMinute - inMinute));
    inMinute += count;
    return fitting;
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
      warn(`Could not delete the old entries of the ${table.title}:`, error);
    }
  };

  return {
    add(rows) {
      const time = now();
      const fitting = rows.slice(0, withinRate(time.getTime(), rows.length));
      if (!fitting.length) {
        return;
      }
      cleanUp(time);
      // A log that can't be written to (busy, full, or a disk problem) loses the entries, not what is logged
      try {
        database.exec('begin immediate');
        try {
          fitting.forEach((row) => insert.run(toMinute(row.time), ...row.values));
          database.exec('commit');
        } catch (error) {
          // SQLite ends the transaction itself on some errors, as on a full database
          if (database.isTransaction) {
            database.exec('rollback');
          }
          throw error;
        }
      } catch (error) {
        warn(`Could not write to the ${table.title}:`, error);
      }
    },
    close: () => database.close(),
  };
}

/**
 * The log of `path`, opened at its first entry. A log that can't be opened loses its entries
 * until it can be: that is tried again after a minute. So a folder that the app could not write
 * to at first does not need a restart. And a new file is not lost to the replica that could not
 * switch it to WAL mode because another replica was just doing that: SQLite says at once that
 * the database is locked then, without waiting as it does for a write.
 */
export function openLogWhenPossible(path: string, table: LogTable, options: LogOptions = {}): Log {
  const { now = () => new Date() } = options;
  let log: Log | undefined;
  let nextTry = 0;

  const open = (time: number) => {
    try {
      log = openLog(path, table, options);
    } catch (error) {
      nextTry = time + minute;
      console.error(`The ${table.title} ${path} can't be opened, so nothing is logged in it for now:`, error);
    }
  };

  return {
    add(rows) {
      const time = now().getTime();
      if (!log && time >= nextTry) {
        open(time);
      }
      log?.add(rows);
    },
    close: () => log?.close(),
  };
}

// The time to the minute, in UTC: enough to see when something was logged, not who did it
export function toMinute(time: Date): string {
  return time.toISOString().slice(0, 16);
}

function monthsBefore(time: Date, months: number): Date {
  const before = new Date(time);
  before.setUTCMonth(before.getUTCMonth() - months);
  return before;
}
