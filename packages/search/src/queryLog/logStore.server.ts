import { Worker } from 'node:worker_threads';
import type { SQLInputValue } from 'node:sqlite';
import {
  createLogWriter, type LogBatch, type LogReport, type LogTable, type LogWriterSettings,
} from './logWriter.server.ts';

export type { LogTable } from './logWriter.server.ts';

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

/** An entry: its time, and the values of the other columns of the table, in their order */
export type LogRow = {
  time: Date;
  values: SQLInputValue[];
};

export type Log = {
  // Hands the entries to the writer, and returns at once
  add: (rows: LogRow[]) => void;
  // Done when the writer has written what was added before
  flush: () => Promise<void>;
  close: () => Promise<void>;
};

// How long the writer waits for another, in ms. It waits in its own thread, so the requests of the
// process don't wait with it; other replicas hold the lock for less than a millisecond
const busyTimeout = 5_000;

const minute = 60_000;

type FromWriter = 'flushed' | { level: Parameters<LogReport>[0]; text: string; detail: string };
type ToWriter = LogBatch | 'flush' | 'close';

// The worker gets the writer as its source text (logWriter.server.ts says why)
const writerSource = `
  const { parentPort, workerData } = process.getBuiltinModule('node:worker_threads');
  const writer = (${createLogWriter.toString()})(
    workerData,
    (level, text, detail) => parentPort.postMessage({ level, text, detail }),
  );
  parentPort.on('message', (message) => {
    if (message === 'flush') {
      parentPort.postMessage('flushed');
    } else if (message === 'close') {
      writer.close();
      parentPort.close();
    } else {
      writer.write(message);
    }
  });
`;

/**
 * A log in a SQLite database that the processes of all replicas write to at the same time. Each
 * process writes in a worker thread of its own, so what is logged never waits for its log. The
 * database is opened at the first entry, and tried again a minute after it could not be
 * (logWriter.server.ts). The entries of one `add` are written together, or not at all.
 */
export function openLog(path: string, table: LogTable, {
  maxPerMinute = 120, maxBytes = 1024 ** 3, keepMonths = 12, now = () => new Date(),
}: LogOptions = {}): Log {
  const settings: LogWriterSettings = { path, table, maxBytes, keepMonths, busyTimeout };
  const worker = new Worker(writerSource, { eval: true, workerData: settings });
  // The process does not stay up for its log; only while something waits for the writer
  worker.unref();
  const send = (message: ToWriter) => worker.postMessage(message);

  let stopped = false;
  const waiting: (() => void)[] = [];
  worker.on('message', (message: FromWriter) => {
    if (message !== 'flushed') {
      console[message.level](message.text, message.detail);
      return;
    }
    waiting.shift()?.();
    if (!waiting.length) {
      worker.unref();
    }
  });
  worker.on('error', (error) => console.error(`The writer of the ${table.title} stopped:`, error));
  worker.on('exit', () => {
    stopped = true;
    waiting.splice(0).forEach((resolve) => resolve());
  });

  let minuteStart = 0;
  let inMinute = 0;

  // Said at the first entry after the minute: the log itself does not show what is not in it
  const sayDropped = () => {
    if (inMinute > maxPerMinute) {
      console.warn(`The ${table.title} takes ${maxPerMinute} entries a minute. Dropped in the minute from `
        + `${toMinute(new Date(minuteStart))}: ${inMinute - maxPerMinute}`);
    }
  };

  // How many of `count` entries fit in this minute. Counted here, before the writer, so that no
  // more entries wait for it than the limit lets through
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

  const flush = () => new Promise<void>((resolve) => {
    if (stopped) {
      resolve();
      return;
    }
    worker.ref();
    waiting.push(resolve);
    send('flush');
  });

  return {
    add(rows) {
      const time = now().getTime();
      const fitting = rows.slice(0, withinRate(time, rows.length));
      if (fitting.length) {
        send({ time, rows: fitting.map((row) => ({ time: toMinute(row.time), values: row.values })) });
      }
    },
    flush,
    async close() {
      await flush();
      send('close');
    },
  };
}

// The time to the minute, in UTC: enough to see when something was logged, not who did it
export function toMinute(time: Date): string {
  return time.toISOString().slice(0, 16);
}
