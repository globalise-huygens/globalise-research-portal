import { execFile } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { maxQueryLength, openQueryLog, toMinute, type QueryLog, type QueryLogOptions } from './queryLogStore.server';

const run = promisify(execFile);
const storeUrl = new URL('./queryLogStore.server.ts', import.meta.url).href;

let dir: string;
let path: string;
let opened: QueryLog[];

const open = (options?: QueryLogOptions) => {
  const log = openQueryLog(path, options);
  opened.push(log);
  return log;
};

const rows = () => {
  const database = new DatabaseSync(path, { readOnly: true });
  try {
    return database.prepare('select time, query, tab, results from search_queries order by id').all();
  } finally {
    database.close();
  }
};

const entry = { query: 'peper', tab: 'documents', results: 12 };

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'query-log-'));
  path = join(dir, 'search-log.db');
  opened = [];
});

afterEach(() => {
  opened.forEach((log) => log.close());
  rmSync(dir, { recursive: true, force: true });
});

describe('openQueryLog', () => {
  it('keeps the query, the tab, the number of results and the time to the minute', () => {
    open({ now: () => new Date('2026-12-08T14:31:47.123Z') }).add(entry);
    expect(rows()).toEqual([{ time: '2026-12-08T14:31', query: 'peper', tab: 'documents', results: 12 }]);
  });

  it(`cuts a query to ${maxQueryLength} characters`, () => {
    open().add({ ...entry, query: 'a'.repeat(2000) });
    expect(rows()[0].query).toHaveLength(maxQueryLength);
  });

  it('drops the entries above the number per minute, and takes them again the next minute', () => {
    let time = new Date('2026-12-08T14:31:00Z');
    const log = open({ maxPerMinute: 2, now: () => time });
    log.add(entry);
    log.add(entry);
    log.add(entry);
    time = new Date('2026-12-08T14:32:00Z');
    log.add(entry);
    expect(rows().map(({ time }) => time)).toEqual(['2026-12-08T14:31', '2026-12-08T14:31', '2026-12-08T14:32']);
  });

  it('deletes the entries older than twelve months', () => {
    let time = new Date('2025-12-01T10:00:00Z');
    const log = open({ now: () => time });
    log.add({ ...entry, query: 'old' });
    time = new Date('2026-06-01T10:00:00Z');
    log.add({ ...entry, query: 'half a year' });
    time = new Date('2026-12-08T10:00:00Z');
    log.add({ ...entry, query: 'new' });
    expect(rows().map(({ query }) => query)).toEqual(['half a year', 'new']);
  });

  it('loses an entry, not the search, when the database is full', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const log = open({ maxBytes: 64 * 1024, maxPerMinute: Infinity });
    expect(() => {
      for (let i = 0; i < 1000; i++) {
        log.add({ ...entry, query: 'a'.repeat(maxQueryLength) });
      }
    }).not.toThrow();
    expect(rows().length).toBeLessThan(1000);
    expect(warn).toHaveBeenCalledWith('Could not write to the query log:', expect.stringContaining('full'));
    warn.mockRestore();
  });

  it('takes the entries of four processes that write at the same time', async () => {
    // Made before the processes start, as the first search of a replica would
    open();
    const perProcess = 500;
    const script = `
      import { openQueryLog } from ${JSON.stringify(storeUrl)};
      const log = openQueryLog(${JSON.stringify(path)}, { maxPerMinute: Infinity });
      for (let i = 0; i < ${perProcess}; i++) log.add({ query: 'q' + i, tab: 'documents', results: i });
      log.close();
    `;
    await Promise.all([1, 2, 3, 4].map(() => run(process.execPath, ['--input-type=module', '-e', script])));
    expect(rows()).toHaveLength(4 * perProcess);
  }, 30_000);
});

describe('toMinute', () => {
  it('is the time in UTC, to the minute', () => {
    expect(toMinute(new Date('2026-12-08T23:59:59+01:00'))).toBe('2026-12-08T22:59');
  });
});

