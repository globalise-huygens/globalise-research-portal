import { isLinkedArtNode, type LinkedArtNode } from '@globalise/common';
import { createObjectCardSplat } from '@globalise/common/uri';
import { toYears } from '../dateText';
import type { Period } from '../dateText';

// The bounds of a period in a record
const bounds = ['begin_of_the_begin', 'end_of_the_begin', 'begin_of_the_end', 'end_of_the_end'];
// What a record says of its sources is not of the record itself: a book has its own year
const sources = new Set(['referred_to_by', 'subject_of']);
// The voyages of a ship: links to records of their own
const voyagesKey = 'moved_by';

/**
 * Whether a text is the name of a record of a type as the object card has it: `ship:DAS_ship0960`,
 * `voyage:11756`. Letters, digits, `_`, `.` and `-` only: a name is made into an address that the
 * server reads, so it can't hold a path or a query
 */
export function isRecordName(name: string, type: 'ship' | 'voyage'): boolean {
  return name.startsWith(`${type}:`) && /^[\w.-]+$/.test(name.slice(type.length + 1)) && !name.includes('..');
}

/**
 * The records of the voyages of a ship, as they are named in the object card: `voyage:11756`.
 * The record of a ship only links to them; their dates are in their own records.
 */
export function findVoyages(ship: LinkedArtNode): string[] {
  const voyages = Array.isArray(ship[voyagesKey]) ? ship[voyagesKey] : [];
  const names = voyages.flatMap((voyage) => (isLinkedArtNode(voyage) && voyage.id ? createObjectCardSplat(voyage.id) ?? [] : []));
  return [...new Set(names)].filter((name) => isRecordName(name, 'voyage'));
}

/**
 * The years in which a ship is known, from the first to the last date that its record and the
 * records of its voyages give: when it was built, bought or hired, the periods of its names, its
 * voyages, its wreck. The index of the ships has few of these (DECISIONS.md, decisions 212 and 214).
 */
export function toActiveYears(record: LinkedArtNode, voyages: readonly LinkedArtNode[] = []): Period {
  return toYears([record, ...voyages].flatMap((node) => findDates(node)));
}

// Every date of every period in a record, wherever it is, but not those of its sources
function findDates(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.flatMap(findDates);
  }
  if (typeof value !== 'object' || value === null) {
    return [];
  }
  const node = value as Record<string, unknown>;
  const own = node.type === 'TimeSpan' ? bounds.flatMap((bound) => (typeof node[bound] === 'string' ? [node[bound]] : [])) : [];
  return [...own, ...Object.entries(node).flatMap(([key, below]) => (sources.has(key) ? [] : findDates(below)))];
}
