import type { DatabaseSync, SQLInputValue, StatementSync } from 'node:sqlite';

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

/** What the writer of a log needs to know, once */
export type LogWriterSettings = {
  path: string;
  table: LogTable;
  maxBytes: number;
  keepMonths: number;
  // How long a writer waits for another, in ms
  busyTimeout: number;
};

/** The entries of one `add`, written together, and when they were added (ms) */
export type LogBatch = {
  time: number;
  rows: { time: string; values: SQLInputValue[] }[];
};

/** What the writer says: passed on to the output of the process, as `console[level](text, detail)` */
export type LogReport = (level: 'warn' | 'error', text: string, detail: string) => void;

export type LogWriter = {
  write: (batch: LogBatch) => void;
  close: () => void;
};

/**
 * The writer of a log: the part that works with SQLite, which is synchronous. It runs in a worker
 * thread (logStore.server.ts), so that a process that waits for its log still answers its
 * requests. The worker gets it as its source text, as a separate file would not be in the build
 * of the server: so it uses nothing from outside this function, and gets its modules with
 * `process.getBuiltinModule`.
 *
 * The database is opened at the first entry. A log that can't be opened loses its entries until
 * it can be: that is tried again after a minute. So a folder that the app could not write to at
 * first does not need a restart. And a new file is not lost to the replica that could not switch
 * it to WAL mode because another replica was just doing that: SQLite says at once that the
 * database is locked then, without waiting as it does for a write.
 */
export function createLogWriter(
  { path, table: { name, columns, title }, maxBytes, keepMonths, busyTimeout }: LogWriterSettings,
  report: LogReport,
): LogWriter {
  const sqlite = process.getBuiltinModule('node:sqlite');
  const minute = 60_000;
  const day = 24 * 60 * minute;
  const columnNames = Object.keys(columns);

  const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

  let database: DatabaseSync | undefined;
  let insert: StatementSync;
  let deleteBefore: StatementSync;
  let nextTry = 0;
  let nextCleanup = 0;

  // A log that was made before a column was kept gets the column
  const addMissingColumns = (opened: DatabaseSync) => {
    const has = (column: string) =>
      opened.prepare('select 1 from pragma_table_info(?) where name = ?').get(name, column) !== undefined;
    for (const [column, type] of Object.entries(columns)) {
      if (has(column)) {
        continue;
      }
      try {
        opened.exec(`alter table ${name} add column ${column} ${type}`);
      } catch (error) {
        // Another replica may have added it in the meantime
        if (!has(column)) {
          throw error;
        }
      }
    }
  };

  // A database that can't be set up is closed again: it is opened anew at the next try
  const open = (time: number) => {
    let opened: DatabaseSync | undefined;
    try {
      opened = new sqlite.DatabaseSync(path, { timeout: busyTimeout });
      opened.exec('pragma journal_mode = wal; pragma synchronous = normal;');
      const pageSize = opened.prepare('pragma page_size').get()!.page_size as number;
      opened.exec(`pragma max_page_count = ${Math.ceil(maxBytes / pageSize)};`);
      opened.exec(`
        create table if not exists ${name} (
          id   integer primary key,
          time text    not null,
          ${Object.entries(columns).map(([column, type]) => `${column} ${type}`).join(',\n          ')}
        );
        create index if not exists ${name}_time on ${name} (time);
      `);
      addMissingColumns(opened);
      insert = opened.prepare(
        `insert into ${name} (time, ${columnNames.join(', ')}) values (?${', ?'.repeat(columnNames.length)})`,
      );
      deleteBefore = opened.prepare(`delete from ${name} where time < ?`);
      database = opened;
    } catch (error) {
      opened?.close();
      nextTry = time + minute;
      report('error', `The ${title} ${path} can't be opened, so nothing is logged in it for now:`, messageOf(error));
    }
  };

  // Once a day per process: deleting the same old entries twice is harmless. Apart from the
  // writing of an entry, and before it: a full database only gets room again by deleting. What
  // fails is tried again after a minute, not at every entry, as a busy database is waited for
  const cleanUp = (time: number) => {
    if (time < nextCleanup) {
      return;
    }
    const before = new Date(time);
    before.setUTCMonth(before.getUTCMonth() - keepMonths);
    try {
      deleteBefore.run(before.toISOString().slice(0, 16));
      nextCleanup = time + day;
    } catch (error) {
      nextCleanup = time + minute;
      report('warn', `Could not delete the old entries of the ${title}:`, messageOf(error));
    }
  };

  return {
    write({ time, rows }) {
      if (!database && time >= nextTry) {
        open(time);
      }
      if (!database) {
        return;
      }
      cleanUp(time);
      // A log that can't be written to (busy, full, or a disk problem) loses the entries
      try {
        database.exec('begin immediate');
        try {
          rows.forEach((row) => insert.run(row.time, ...row.values));
          database.exec('commit');
        } catch (error) {
          // SQLite ends the transaction itself on some errors, as on a full database
          if (database.isTransaction) {
            database.exec('rollback');
          }
          throw error;
        }
      } catch (error) {
        report('warn', `Could not write to the ${title}:`, messageOf(error));
      }
    },
    close: () => database?.close(),
  };
}
