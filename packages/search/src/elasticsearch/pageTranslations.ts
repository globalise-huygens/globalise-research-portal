import { findByPath, getContent, isClassifiedAs, label, type LinkedArtNode } from '@globalise/common';
import { parseCanvasName } from '@globalise/common/uri';
import type { Snippet } from '../indices/documents/snippets';
import { toScanNumber } from './scanNumber';

const translation = 'http://vocab.getty.edu/aat/300027389';

export type PageTranslation = {
  // The number of the scan of the page
  scan: string;
  text: string;
};

/**
 * The English translation of each page of a document that has one, in the order of the document,
 * from the record of the document on the data server: the record that the translation of the
 * viewer comes from (`findTranslation` of @globalise/metadata).
 */
export function findPageTranslations(document: LinkedArtNode): PageTranslation[] {
  return findByPath(document, ['part']).flatMap((page) => {
    const scan = findByPath(page, ['shows', 'digitally_shown_by']).map((image) => parseCanvasName(label(image))?.page).find(Boolean);
    const translated = findByPath(page, ['carries', 'referred_to_by']).find((text) => isClassifiedAs(text, translation));
    return scan && translated ? [{ scan: toScanNumber(scan), text: getContent(translated) }] : [];
  });
}

/**
 * The scan that each snippet of the translation of a document is on: the page whose translation
 * has its text. `snippets` are in the order of the text, so each is looked for from the page of
 * the one before. A snippet whose text is on no page, as one that runs from a page into the next
 * is, has no scan.
 */
export function locateTranslationSnippets(snippets: readonly Snippet[], pages: readonly PageTranslation[]): (string | undefined)[] {
  const texts = pages.map(({ text }) => withSingleSpaces(text));
  let searchFrom = 0;
  return snippets.map(({ text }) => {
    const wanted = withSingleSpaces(text);
    const found = texts.findIndex((pageText, at) => at >= searchFrom && pageText.includes(wanted));
    if (found === -1) {
      return undefined;
    }
    searchFrom = found;
    return pages[found].scan;
  });
}

// The index can have the end of a line of a page as a space
const withSingleSpaces = (text: string) => text.replace(/\s+/g, ' ').trim();
