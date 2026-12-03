import { parseDocumentName } from '@globalise/common/uri';
import { type SearchUrlParams, toViewerHref } from '@globalise/router';
import { toScanNumber } from '../../elasticsearch/scanNumber';
import type { Snippet } from './snippets';

/**
 * Where a snippet opens in the viewer. A snippet of the text opens its document with the search,
 * and the viewer goes to the hit of the snippet. The viewer does not search the translation: a
 * snippet of it opens the scan it is on, or else the document, with the translation next to it.
 */
export function toSnippetHref(documentName: string, snippet: Snippet, urlParams: SearchUrlParams): string | undefined {
  const document = parseDocumentName(documentName);
  if (!document) {
    return undefined;
  }
  if (!snippet.isTranslation) {
    return toViewerHref(document, { ...urlParams, snippet: snippet.text });
  }
  const scan = snippet.page ? { inventory: document.inventory, page: snippet.page } : document;
  return toViewerHref(scan, { ...urlParams, view: 'translation' });
}

/**
 * What a snippet says before its text: the scan it is on. With `namesText`, for a document that
 * shows snippets of its translation, also which of the two texts it is from: a translation is
 * generated, and should not be read for the original.
 */
export function toSnippetLabel({ page, isTranslation }: Snippet, namesText: boolean): string | undefined {
  const scan = page && toScanNumber(page);
  if (!namesText) {
    return scan && `Scan ${scan}`;
  }
  const text = isTranslation ? 'English translation' : 'Original';
  return scan ? `${text} · scan ${scan}` : text;
}
