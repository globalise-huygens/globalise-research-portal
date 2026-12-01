import { readFileSync } from 'node:fs';
import type { Har, HarEntry, HarHeader, HarRequest } from './HarModel.ts';
import type { ReplayRequest } from './replayRequest.ts';

const headersSetByFetch = ['host', 'content-length', 'connection'];

export function readHar(path: string): ReplayRequest[] {
  const { log: { entries } } = JSON.parse(readFileSync(path, 'utf8')) as Har;
  const recordingStart = toTime(entries[0]);
  return entries.map((entry) => ({
    offset: toTime(entry) - recordingStart,
    url: entry.request.url,
    init: toRequestInit(entry.request),
  }));
}

function toRequestInit(
  { method, headers, postData }: HarRequest,
): RequestInit {
  const headersInit: HeadersInit = headers
    .filter(isReplayableHeader)
    .map(({ name, value }) => [name, value]);
  return {
    method,
    headers: headersInit,
    body: postData?.text,
  };
}

function isReplayableHeader({ name }: HarHeader) {
  return !headersSetByFetch.includes(name.toLowerCase());
}

function toTime(entry: HarEntry) {
  return Date.parse(entry.startedDateTime);
}
