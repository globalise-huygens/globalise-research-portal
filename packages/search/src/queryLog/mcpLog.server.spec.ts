import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openLog, type Log, type LogOptions } from './logStore.server.ts';
import {
  createMcpLogHandler, maxArgumentsLength, mcpLogPath, mcpToolCalls, type McpLogBatch,
} from './mcpLog.server.ts';

let dir: string;
let path: string;
let opened: Log[];

const now = () => new Date('2026-12-08T14:31:47Z');

const handlerFor = (options: LogOptions = {}) => {
  const log = openLog(path, mcpToolCalls, { now, ...options });
  opened.push(log);
  return createMcpLogHandler(log, { now, ...options });
};

const post = (body: unknown, init: RequestInit = {}) => new Request(`http://localhost${mcpLogPath}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: typeof body === 'string' ? body : JSON.stringify(body),
  ...init,
});

// The database is made at the first entry
const read = () => {
  if (!existsSync(path)) {
    return [];
  }
  const database = new DatabaseSync(path, { readOnly: true });
  try {
    return database.prepare('select time, tool, arguments, results, error, ms, version from mcp_tool_calls order by id').all();
  } finally {
    database.close();
  }
};

const call = {
  time: '2026-12-08T14:30', tool: 'search_documents', arguments: '{"query":"peper"}', results: 1234, error: false, ms: 812,
};
const batch: McpLogBatch = { version: '0.2.0', calls: [call], dropped: 0 };

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'mcp-log-'));
  path = join(dir, 'mcp-log.db');
  opened = [];
});

// What the logs that are open have written
const rows = async () => {
  await Promise.all(opened.map((log) => log.flush()));
  return read();
};

afterEach(async () => {
  await Promise.all(opened.map((log) => log.close()));
  rmSync(dir, { recursive: true, force: true });
});

describe('createMcpLogHandler', () => {
  it('keeps the tool, its arguments, results, error, time and version of each call', async () => {
    const handle = handlerFor();
    const response = await handle(post({
      ...batch,
      calls: [call, { ...call, tool: 'get_scan', arguments: '{}', results: null, error: true, ms: 40 }],
    }));
    expect(response.status).toBe(204);
    expect(await rows()).toEqual([
      { time: '2026-12-08T14:30', tool: 'search_documents', arguments: '{"query":"peper"}', results: 1234, error: 0, ms: 812, version: '0.2.0' },
      { time: '2026-12-08T14:30', tool: 'get_scan', arguments: '{}', results: null, error: 1, ms: 40, version: '0.2.0' },
    ]);
  });

  it(`cuts the arguments to ${maxArgumentsLength} characters`, async () => {
    await handlerFor()(post({ ...batch, calls: [{ ...call, arguments: 'a'.repeat(5000) }] }));
    expect(((await rows())[0].arguments as string)).toHaveLength(maxArgumentsLength);
  });

  it('takes the time of the MCP when it can be right, otherwise the time the calls arrive', async () => {
    await handlerFor()(post({
      ...batch,
      calls: [{ ...call, time: '2026-12-06T09:00' }, { ...call, time: '2027-01-01T00:00' }, { ...call, time: '2025-01-01T00:00' }],
    }));
    expect((await rows()).map(({ time }) => time)).toEqual(['2026-12-06T09:00', '2026-12-08T14:31', '2026-12-08T14:31']);
  });

  it('refuses what is not a batch of tool calls, and keeps none of it', async () => {
    const handle = handlerFor();
    expect((await handle(post('not json'))).status).toBe(400);
    expect((await handle(post({ ...batch, calls: [{ ...call, tool: 'DROP TABLE' }] }))).status).toBe(400);
    expect((await handle(post({ ...batch, calls: [call, { ...call, results: -1 }] }))).status).toBe(400);
    expect((await handle(post({ ...batch, calls: Array(1001).fill(call) }))).status).toBe(400);
    expect((await handle(post('x'.repeat(3 * 1024 ** 2)))).status).toBe(413);
    expect((await handle(new Request(`http://localhost${mcpLogPath}`)))).toMatchObject({ status: 405 });
    expect(await rows()).toEqual([]);
  });

  it('keeps no more calls a minute than its limit', async () => {
    const handle = handlerFor({ maxPerMinute: 3 });
    await handle(post({ ...batch, calls: [call, call] }));
    await handle(post({ ...batch, calls: [call, call] }));
    expect(await rows()).toHaveLength(3);
  });

  it('answers without a log too, as in development', async () => {
    expect((await createMcpLogHandler(undefined)(post(batch))).status).toBe(204);
  });

  it('says how many calls the MCP could not keep', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await handlerFor()(post({ ...batch, dropped: 12 }));
    expect(warn).toHaveBeenCalledWith('The MCP could not send 12 tool calls to the MCP log');
    warn.mockRestore();
  });
});

describe('openLog', () => {
  it('writes the entries of one add together, or not at all', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const log = openLog(path, mcpToolCalls, { now });
    opened.push(log);
    const row = (tool: string | null) => ({ time: now(), values: [tool, '{}', null, 0, 1, '0.2.0'] });
    log.add([row('a'), row(null)]);
    log.add([row('b'), row('c')]);
    expect((await rows()).map(({ tool }) => tool)).toEqual(['b', 'c']);
    expect(warn).toHaveBeenCalledWith('Could not write to the MCP log:', expect.stringContaining('NOT NULL'));
    warn.mockRestore();
  });
});
