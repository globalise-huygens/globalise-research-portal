import { maxResultWindow } from '../elasticsearch/resultWindow';

// How many pages are listed on each side of the open page
const pagesAround = 2;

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

/**
 * The pages to list: the first, the last, and the pages around the open one. `null` stands for the
 * pages that are left out between them.
 */
export function toShownPages(page: number, lastPage: number): (number | null)[] {
  const pages = [1, lastPage];
  for (let near = page - pagesAround; near <= page + pagesAround; near++) {
    pages.push(near);
  }
  const shown = [...new Set(pages)].filter((shownPage) => shownPage >= 1 && shownPage <= lastPage).sort((a, b) => a - b);
  // One page that would be left out is listed: "1 2 3" says more than "1 … 3"
  return shown.flatMap((shownPage, at) => {
    const gap = at > 0 ? shownPage - shown[at - 1] - 1 : 0;
    if (gap === 1) {
      return [shownPage - 1, shownPage];
    }
    return gap > 1 ? [null, shownPage] : [shownPage];
  });
}

/** Which of the results a page shows: "11–20 of 188,154" */
export function toRangeText(page: number, pageSize: number, shown: number, total: number): string {
  const first = (page - 1) * pageSize + 1;
  const range = shown > 1 ? `${toNumberText(first)}–${toNumberText(first + shown - 1)}` : toNumberText(first);
  return `${range} of ${toNumberText(total)}`;
}

export const toNumberText = (number: number) => number.toLocaleString('en-US');
