import { z } from 'zod';
import { createServerFn } from '@tanstack/react-start';
import { fetchJson, isLinkedArtNode, type LinkedArtNode } from '@globalise/common';
import { createObjectCardSplat, idBase } from '@globalise/common/uri';
import { searchPageSizes } from '@globalise/router';
import type { Period } from '../indices/dateText';
import { findVoyages, toActiveYears } from '../indices/records/activeYears';
import { createTimedCache, oneHour } from './timedCache';

// As many records as are read at the same time
const concurrency = 16;
// How long the read of one record may take
const recordTimeout = 8000;
// A ship with more voyages than this is not read: its years would take too long
const maxVoyages = 500;

const ActiveYearsRequestSchema = z.object({
  // The addresses of the ships of a page of results
  ids: z.array(z.string().max(200)).max(Math.max(...searchPageSizes.map(Number))),
});

// The records change with a new run of the reference data: seldom
const cached = createTimedCache({ maxAge: 24 * oneHour, maxEntries: 20_000, maxKeyLength: 200 });

/**
 * The years in which each ship of a page is known, by its address: read from its record and the
 * records of its voyages, because the index of the ships has few of its dates (DECISIONS.md,
 * decisions 212 and 214). A ship that could not be read whole is not in the answer: half its
 * voyages would give the wrong years.
 */
const activeYears = createServerFn({ method: 'POST' })
  .validator(ActiveYearsRequestSchema)
  .handler(async ({ data }): Promise<Record<string, Period>> => {
    const read = limit(concurrency);
    const years = await Promise.allSettled(data.ids.map(async (id): Promise<[string, Period][]> => {
      const name = createObjectCardSplat(id);
      return name?.startsWith('ship:') ? [[id, await cached(name, () => readActiveYears(name, read))]] : [];
    }));
    return Object.fromEntries(years.flatMap((answer) => (answer.status === 'fulfilled' ? answer.value : [])));
  });

export default activeYears;

type Read = <T>(task: () => Promise<T>) => Promise<T>;

async function readActiveYears(ship: string, read: Read): Promise<Period> {
  const record = await read(() => readRecord(ship));
  const voyages = findVoyages(record);
  if (voyages.length > maxVoyages) {
    throw new Error(`${ship} has ${voyages.length} voyages: too many to read`);
  }
  return toActiveYears(record, await Promise.all(voyages.map((voyage) => read(() => readRecord(voyage)))));
}

// A record by its name in the object card (`ship:DAS_ship0960`): always from the data of the portal
async function readRecord(name: string): Promise<LinkedArtNode> {
  const record = await fetchJson<unknown>(`${idBase}/${encodeURI(name)}.json`, {
    headers: { accept: 'application/ld+json, application/json' },
    signal: AbortSignal.timeout(recordTimeout),
  });
  if (!isLinkedArtNode(record)) {
    throw new Error(`${name} is no record`);
  }
  return record;
}

// Runs the tasks it is given, `max` of them at the same time
function limit(max: number): Read {
  let running = 0;
  const waiting: (() => void)[] = [];
  return async (task) => {
    if (running >= max) {
      await new Promise<void>((resolve) => waiting.push(resolve));
    }
    running++;
    try {
      return await task();
    } finally {
      running--;
      waiting.shift()?.();
    }
  };
}
