import { execFile } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  maxQueryLength, openQueryLog, toMinute, type QueryLog, type QueryLogOptions,
} from './queryLogStore.server';

const run = promisify(execFile);
const storeUrl = new URL('./queryLogStore.server.ts', import.meta.url).href;

let dir: string;
let path: string;
let opened: QueryLog[];

const open = (options?: QueryLogOptions, of = path) => {
  const log = openQueryLog(of, options);
  opened.push(log);
  return log;
};

const read = (of = path) => {
  const database = new DatabaseSync(of, { readOnly: true });
  try {
    return database.prepare('select time, query, tab, results, filtered from search_queries order by id').all();
  } finally {
    database.close();
  }
};

const entry = { query: 'peper', tab: 'documents', results: 12, filtered: false };

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'query-log-'));
  path = join(dir, 'search-log.db');
  opened = [];
});

// What the logs that are open have written
const rows = async (of = path) => {
  await Promise.all(opened.map((log) => log.flush()));
  return read(of);
};

afterEach(async () => {
  await Promise.all(opened.map((log) => log.close()));
  rmSync(dir, { recursive: true, force: true });
});

describe('openQueryLog', () => {
  it('keeps the query, the tab, the number of results, whether a filter was on and the time to the minute', async () => {
    const log = open({ now: () => new Date('2026-12-08T14:31:47.123Z') });
    log.add(entry);
    log.add({ ...entry, results: 0, filtered: true });
    expect(await rows()).toEqual([
      { time: '2026-12-08T14:31', query: 'peper', tab: 'documents', results: 12, filtered: 0 },
      { time: '2026-12-08T14:31', query: 'peper', tab: 'documents', results: 0, filtered: 1 },
    ]);
  });

  it('adds the filter to a log from before it was kept, whose entries don\'t say', async () => {
    const before = new DatabaseSync(path);
    before.exec(`
      create table search_queries (id integer primary key, time text not null, query text not null, tab text not null, results integer not null);
      insert into search_queries (time, query, tab, results) values ('2026-12-08T10:00', 'paard', 'documents', 3);
    `);
    before.close();
    const first = open();
    first.add({ ...entry, filtered: true });
    await first.flush();
    // Opened again: the column is there now
    open().add(entry);
    expect((await rows()).map(({ query, filtered }) => [query, filtered])).toEqual([['paard', null], ['peper', 1], ['peper', 0]]);
  });

  it(`cuts a query to ${maxQueryLength} characters`, async () => {
    open().add({ ...entry, query: 'a'.repeat(2000) });
    expect((await rows())[0].query).toHaveLength(maxQueryLength);
  });

  it('drops the entries above the number per minute, says how many, and takes them again the next minute', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    let time = new Date('2026-12-08T14:31:00Z');
    const log = open({ maxPerMinute: 2, now: () => time });
    for (let i = 0; i < 5; i++) {
      log.add(entry);
    }
    expect(warn).not.toHaveBeenCalled();
    time = new Date('2026-12-08T14:32:00Z');
    log.add(entry);
    expect((await rows()).map(({ time }) => time)).toEqual(['2026-12-08T14:31', '2026-12-08T14:31', '2026-12-08T14:32']);
    expect(warn).toHaveBeenCalledExactlyOnceWith(
      'The query log takes 2 entries a minute. Dropped in the minute from 2026-12-08T14:31: 3',
    );
    warn.mockRestore();
  });

  it('deletes the entries older than twelve months', async () => {
    let time = new Date('2025-12-01T10:00:00Z');
    const log = open({ now: () => time });
    log.add({ ...entry, query: 'old' });
    time = new Date('2026-06-01T10:00:00Z');
    log.add({ ...entry, query: 'half a year' });
    time = new Date('2026-12-08T10:00:00Z');
    log.add({ ...entry, query: 'new' });
    expect((await rows()).map(({ query }) => query)).toEqual(['half a year', 'new']);
  });

  it('loses an entry, not the search, when the database is full', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const log = open({ maxBytes: 64 * 1024, maxPerMinute: Infinity });
    expect(() => {
      for (let i = 0; i < 1000; i++) {
        log.add({ ...entry, query: 'a'.repeat(maxQueryLength) });
      }
    }).not.toThrow();
    expect((await rows()).length).toBeLessThan(1000);
    expect(warn).toHaveBeenCalledWith('Could not write to the query log:', expect.stringContaining('full'));
    warn.mockRestore();
  });

  it('deletes the old entries of a full database too, which then takes entries again', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    let time = new Date('2025-06-01T10:00:00Z');
    const log = open({ maxBytes: 64 * 1024, maxPerMinute: Infinity, now: () => time });
    for (let i = 0; i < 1000; i++) {
      log.add({ ...entry, query: 'a'.repeat(maxQueryLength) });
    }
    await log.flush();
    expect(warn).toHaveBeenCalledWith('Could not write to the query log:', expect.stringContaining('full'));
    // As long as the entries that did not fit: a short one can still fit in a full database
    const later = 'b'.repeat(maxQueryLength);
    time = new Date('2026-12-08T10:00:00Z');
    log.add({ ...entry, query: later });
    expect((await rows()).map(({ query }) => query)).toEqual([later]);
    warn.mockRestore();
  });

  it('does not wait for a log that is locked, and writes the entry when it is free again', async () => {
    const log = open();
    log.add({ ...entry, query: 'first' });
    await log.flush();
    const other = new DatabaseSync(path);
    other.exec('begin immediate');
    log.add({ ...entry, query: 'while locked' });
    // Released by this thread, which can only happen when the add above did not wait
    await new Promise((resolve) => setTimeout(resolve, 300));
    other.exec('commit');
    other.close();
    expect((await rows()).map(({ query }) => query)).toEqual(['first', 'while locked']);
  });

  it('takes the entries of four processes that write at the same time', async () => {
    // Made before the processes start, by a first search
    const first = open();
    first.add(entry);
    await first.flush();
    const perProcess = 500;
    const script = `
      import { openQueryLog } from ${JSON.stringify(storeUrl)};
      const log = openQueryLog(${JSON.stringify(path)}, { maxPerMinute: Infinity });
      for (let i = 0; i < ${perProcess}; i++) log.add({ query: 'q' + i, tab: 'documents', results: i, filtered: false });
      await log.close();
    `;
    await Promise.all([1, 2, 3, 4].map(() => run(process.execPath, ['--input-type=module', '-e', script])));
    // The writers wait for each other, in their own threads: none is lost
    expect(await rows()).toHaveLength(1 + 4 * perProcess);
  }, 30_000);
});

describe('opening the query log', () => {
  it('loses the entries of a log that can\'t be opened, and tries again after a minute', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const folder = join(dir, 'not-there-yet');
    const inFolder = join(folder, 'search-log.db');
    let time = new Date('2026-12-08T14:31:00Z');
    const log = open({ now: () => time }, inFolder);

    log.add({ ...entry, query: 'lost' });
    await log.flush();
    mkdirSync(folder);
    time = new Date('2026-12-08T14:31:59Z');
    log.add({ ...entry, query: 'too soon' });
    expect(error).toHaveBeenCalledTimes(1);

    time = new Date('2026-12-08T14:32:00Z');
    log.add({ ...entry, query: 'kept' });
    log.add({ ...entry, query: 'kept too' });
    expect((await rows(inFolder)).map(({ query }) => query)).toEqual(['kept', 'kept too']);
    expect(error).toHaveBeenCalledTimes(1);
    error.mockRestore();
  });
});

describe('toMinute', () => {
  it('is the time in UTC, to the minute', () => {
    expect(toMinute(new Date('2026-12-08T23:59:59+01:00'))).toBe('2026-12-08T22:59');
  });
});

