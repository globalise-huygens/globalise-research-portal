import { z } from 'zod';
import { openLogWhenPossible, type Log, type LogOptions, type LogTable } from './logStore.server.ts';

/**
 * The MCP log: the tool calls of the Globalise MCP server (mcp.globalise.nl), which runs on
 * another host and so can't write to the log folder of the portal. Once a minute it posts the
 * calls of that minute to `mcpLogPath`. Nothing in them says who made a call (DECISIONS.md,
 * decision 329).
 */
export const mcpLogPath = '/api/mcp-log';

export const maxArgumentsLength = 1000;
const maxCalls = 1000;
const maxBodyBytes = 2 * 1024 ** 2;

const minute = 60_000;
const day = 24 * 60 * minute;

const ToolCallSchema = z.object({
  // UTC, to the minute, as the MCP made the call
  time: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
  tool: z.string().regex(/^[a-z][a-z0-9_]{0,63}$/),
  // The arguments of the call, as JSON
  arguments: z.string().transform((text) => text.slice(0, maxArgumentsLength)),
  // What the tool found, for the tools that count; null for the others
  results: z.number().int().min(0).nullable(),
  error: z.boolean(),
  ms: z.number().int().min(0),
});

const McpLogBatchSchema = z.object({
  version: z.string().max(40),
  calls: z.array(ToolCallSchema).max(maxCalls),
  // Calls the MCP could not keep, as the portal was away too long
  dropped: z.number().int().min(0).default(0),
});

export type McpLogBatch = z.input<typeof McpLogBatchSchema>;

export const mcpToolCalls: LogTable = {
  name: 'mcp_tool_calls',
  columns: {
    tool: 'text not null',
    arguments: 'text not null',
    results: 'integer',
    error: 'integer not null',
    ms: 'integer not null',
    version: 'text not null',
  },
  title: 'MCP log',
};

// The time the MCP gives, when it can be right: a batch that waited for the portal is at most a
// few days old. Otherwise the time it arrived
function timeOf(minuteText: string, now: Date): Date {
  const time = new Date(`${minuteText}:00Z`);
  const age = now.getTime() - time.getTime();
  return age >= -5 * minute && age <= 7 * day ? time : now;
}

const empty = (status: number) => new Response(null, { status });

/**
 * Handles the posts of the MCP: checks a batch and writes its calls, all at once. Answered at
 * once, and the same whether they were kept or not (the limits of the log, or no log).
 */
export function createMcpLogHandler(log: Log | undefined, { now = () => new Date() }: LogOptions = {}) {
  return async (request: Request): Promise<Response> => {
    if (request.method !== 'POST') {
      return new Response(null, { status: 405, headers: { Allow: 'POST' } });
    }
    if (Number(request.headers.get('content-length') ?? 0) > maxBodyBytes) {
      return empty(413);
    }
    const body = await request.text();
    if (body.length > maxBodyBytes) {
      return empty(413);
    }

    let json: unknown;
    try {
      json = JSON.parse(body);
    } catch {
      return empty(400);
    }
    const batch = McpLogBatchSchema.safeParse(json);
    if (!batch.success) {
      return empty(400);
    }

    const { version, calls, dropped } = batch.data;
    const time = now();
    log?.add(calls.map((call) => ({
      time: timeOf(call.time, time),
      values: [call.tool, call.arguments, call.results, call.error ? 1 : 0, call.ms, version],
    })));
    if (dropped) {
      console.warn(`The MCP could not send ${dropped} tool calls to the MCP log`);
    }
    return empty(204);
  };
}

const logPathEnvKey = 'MCP_LOG_DB';

// Made at the first post; without MCP_LOG_DB, as in development and the tests, nothing is kept
let handler: ((request: Request) => Promise<Response>) | undefined;

export function handleMcpLog(request: Request): Promise<Response> {
  const path = process.env[logPathEnvKey];
  handler ??= createMcpLogHandler(path ? openLogWhenPossible(path, mcpToolCalls, { maxPerMinute: 2 * maxCalls }) : undefined);
  return handler(request);
}
