import { z } from 'zod';
import { createServerFn } from '@tanstack/react-start';
import { fetchJson, getJsonUrl, isLinkedArtNode, type LinkedArtNode } from '@globalise/common';
import { createObjectCardSplat, parseObjectCardSplat } from '@globalise/common/uri';
import { searchPageSizes } from '@globalise/router';
import type { Period } from '../indices/dateText';
import { findVoyages, isRecordName, toActiveYears } from '../indices/records/activeYears';
import { createTimedCache, oneHour } from './timedCache';

// As many records as are read at the same time
const concurrency = 16;
// How long the records of a page may take together: after that the ships that are not read yet
// are left out of the answer, and show the years of the index
const deadline = 6000;
// A ship with more voyages than this is not read: its years would take too long
const maxVoyages = 500;

const ActiveYearsRequestSchema = z.object({
  // The addresses of the ships of a page of results
  ids: z.array(z.string().max(200)).max(Math.max(...searchPageSizes.map(Number))),
});

// The records change with a new run of the reference data: seldom
const cached = createTimedCache({ maxAge: 24 * oneHour, maxEntries: 20_000, maxKeyLength: 200 });

// A ship that could not be read is not asked for again for ten minutes: it would be read with all
// its voyages on every page that it is on, and while the data can't be reached on every search
const failedAt = new Map<string, number>();
const retryAfter = oneHour / 6;
const maxFailed = 20_000;

/**
 * The years in which each ship of a page is known, by its address: read from its record and the
 * records of its voyages, because the index of the ships has few of its dates (DECISIONS.md,
 * decisions 212, 214 and 215). A ship that could not be read whole is not in the answer: half its
 * voyages would give the wrong years.
 */
const activeYears = createServerFn({ method: 'POST' })
  .validator(ActiveYearsRequestSchema)
  .handler(async ({ data }): Promise<Record<string, Period>> => {
    const read = limit(concurrency);
    const signal = AbortSignal.timeout(deadline);
    const years = await Promise.all(data.ids.map(async (id): Promise<[string, Period][]> => {
      const name = createObjectCardSplat(id);
      const period = name && isRecordName(name, 'ship') ? await findActiveYears(name, read, signal) : undefined;
      return period ? [[id, period]] : [];
    }));
    return Object.fromEntries(years.flat());
  });

export default activeYears;

type Read = <T>(task: () => Promise<T>) => Promise<T>;

// The error of a request that was stopped by its signal
const isStopped = (error: unknown) => error instanceof DOMException && ['AbortError', 'TimeoutError'].includes(error.name);

async function findActiveYears(ship: string, read: Read, signal: AbortSignal): Promise<Period | undefined> {
  if (Date.now() - (failedAt.get(ship) ?? -retryAfter) < retryAfter) {
    return undefined;
  }
  try {
    return await cached(ship, () => readActiveYears(ship, read, signal));
  } catch (error) {
    // Out of time is no fault of the ship: the next page may have the time. The read of a ship
    // is shared by the pages that ask for it at the same moment, so the time can be another page's
    if (!signal.aborted && !isStopped(error)) {
      if (failedAt.size >= maxFailed) {
        failedAt.clear();
      }
      failedAt.set(ship, Date.now());
    }
    return undefined;
  }
}

async function readActiveYears(ship: string, read: Read, signal: AbortSignal): Promise<Period> {
  const record = await read(() => readRecord(ship, signal));
  const voyages = findVoyages(record);
  if (voyages.length > maxVoyages) {
    throw new Error(`${ship} has ${voyages.length} voyages: too many to read`);
  }
  return toActiveYears(record, await Promise.all(voyages.map((voyage) => read(() => readRecord(voyage, signal)))));
}

// A record by its name in the object card (`ship:DAS_ship0960`), from the data of the portal
async function readRecord(name: string, signal: AbortSignal): Promise<LinkedArtNode> {
  const uri = parseObjectCardSplat(name);
  if (!uri) {
    throw new Error(`${name} is no record of the portal`);
  }
  const record = await fetchJson<unknown>(getJsonUrl(uri), { headers: { accept: 'application/ld+json, application/json' }, signal });
  if (!isLinkedArtNode(record)) {
    throw new Error(`${name} is no record`);
  }
  return record;
}

// Runs the tasks it is given, `max` of them at the same time. A task that ends hands its place
// to the one that waits longest
function limit(max: number): Read {
  let free = max;
  const waiting: (() => void)[] = [];
  return async (task) => {
    if (free > 0) {
      free--;
    } else {
      await new Promise<void>((resolve) => waiting.push(resolve));
    }
    try {
      return await task();
    } finally {
      const next = waiting.shift();
      if (next) {
        next();
      } else {
        free++;
      }
    }
  };
}
