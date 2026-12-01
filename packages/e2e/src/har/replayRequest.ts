import { setTimeout as wait } from 'node:timers/promises';

export type ReplayRequest = {
  offset: number;
  url: string;
  init: RequestInit;
};

export type ReplayedRequest = {
  url: string;
  status: number;
};

export async function replayRequest(
  { offset, url, init }: ReplayRequest,
): Promise<ReplayedRequest> {
  await wait(offset);
  const response = await fetch(url, init);
  await response.arrayBuffer();
  return { url, status: response.status };
}
