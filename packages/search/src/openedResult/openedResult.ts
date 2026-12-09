import { maxSnippets, shownSnippets } from '../indices/documents/snippets';

/**
 * The result that was opened last, and the search that it is a result of: where the way back
 * leads, from the viewer for a document and from its object card for a record. Kept for the tab
 * of the browser (the session storage), so that the viewer can read it, and a reload keeps it.
 */
export type OpenedResult = {
  // The address of the search: its path with its parameters, as "/search?q=rijst&page=2"
  search: string;
  // Which result: the name of a document, or the id of a record
  result: string;
  // The snippet of a document that was opened; without it, the result was opened by its title
  snippet?: OpenedSnippet;
};

export type OpenedSnippet = {
  // Its place in the list of the snippets of the document
  index: number;
  // How many snippets of the document were asked for: that list has it at this place
  listed: number;
};

const storageKey = 'opened-search-result';

const isCount = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0;

function toOpenedSnippet(stored: unknown): OpenedSnippet | undefined {
  const { index, listed } = (stored ?? {}) as Partial<OpenedSnippet>;
  if (!isCount(index) || !isCount(listed) || index >= listed) {
    return undefined;
  }
  return { index, listed: Math.min(Math.max(listed, shownSnippets), maxSnippets) };
}

/** Reads what was stored: undefined for a text that is not an opened result */
export function parseOpenedResult(stored: string | null): OpenedResult | undefined {
  try {
    const { search, result, snippet } = JSON.parse(stored ?? 'null') as Partial<OpenedResult>;
    if (typeof search !== 'string' || typeof result !== 'string') {
      return undefined;
    }
    return { search, result, snippet: toOpenedSnippet(snippet) };
  } catch {
    return undefined;
  }
}

// A browser can refuse the storage (its settings, a private window): the page then opens at its
// top, as it did
export function storeOpenedResult(opened: OpenedResult) {
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(opened));
  } catch {
    // Nothing is remembered
  }
}

export function readOpenedResult(): OpenedResult | undefined {
  try {
    return parseOpenedResult(sessionStorage.getItem(storageKey));
  } catch {
    return undefined;
  }
}

/**
 * The address of the search that a result was opened from last, for a link back to its results
 * in the viewer or on an object card: the search opens at the result that was opened. Undefined
 * when no result was opened from a search in this tab of the browser.
 */
export function getOpenedSearchHref(): string | undefined {
  return readOpenedResult()?.search;
}
