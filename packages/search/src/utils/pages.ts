import { maxResultWindow } from '../elasticsearch/resultWindow';

/**
 * The last page that can be opened: the last page of the results, and no further than Elasticsearch
 * pages into them (resultWindow.ts). A search without results has one, empty, page.
 */
export function getLastPage(total: number, pageSize: number): number {
  return Math.max(Math.ceil(Math.min(total, maxResultWindow) / pageSize), 1);
}

/** Whether a page is one that Elasticsearch gives: none further than it pages into the results */
export const isWithinReach = (page: number, pageSize: number) => page * pageSize <= maxResultWindow;

/** Whether a search has results beyond its last page */
export const hasMoreThanShown = (total: number) => total > maxResultWindow;

/** Which of the results are shown, after `offset` others: "11–20 of 188,154" */
export function toRangeText(offset: number, shown: number, total: number): string {
  const first = offset + 1;
  const range = shown > 1 ? `${toNumberText(first)}–${toNumberText(first + shown - 1)}` : toNumberText(first);
  return `${range} of ${toNumberText(total)}`;
}

export const toNumberText = (number: number) => number.toLocaleString('en-US');
