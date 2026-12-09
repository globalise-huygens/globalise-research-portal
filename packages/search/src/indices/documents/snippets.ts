import type { SearchHighlight, SearchHighlightField } from '@elastic/elasticsearch/lib/api/types';
import type { Offsets } from '@knaw-huc/faceted-search-react';

/** How many snippets of a document a result shows before it is asked for more */
export const shownSnippets = 3;

/**
 * How many snippets one press adds at most. That is all of them ("Show all") for nearly every
 * document; the few that have more for a common word get them in parts, so that a press does not
 * put thousands of lines on the page.
 */
export const maxMoreSnippets = 500;

/**
 * How many snippets of a document can be listed at most, and how many snippets of its translation
 * the index is asked for. The longest document has some 5,000 snippets for the most common word.
 */
export const maxSnippets = 10_000;

/**
 * About how many characters a snippet has: its hits, with as much text before them as after
 * them. The snippets of the text of a document are cut by the search itself (cutSnippets.ts).
 * The index, which cuts those of the list and of the translation, puts the text before the hit
 * first: with its own 100 characters most snippets of these texts ended at their hit
 * (DECISIONS.md, decision 243).
 */
export const snippetSize = 200;

// What the index writes around a hit in the translation, which has no annotations to write it in:
// two characters that no text has
export const hitStart = '\uE000';
export const hitEnd = '\uE001';

// As far into a translation as the index marks hits: one character under what it reads of a text
// to mark it (`index.highlight.max_analyzed_offset`). Without it a search fails on the part of the
// index that has a translation of more than a million characters among its hits, and loses the
// results of that part. The text of a document is not read again to be marked, and has no limit
const maxMarkedTranslation = 999_999;

/**
 * What the index is asked to mark, for at most `count` snippets of each text of a document: its
 * own text and, when the index has it, its English translation. The index marks each with the
 * part of the query that searches it, so the translation only for what is inside `translation:( … )`.
 */
export function toSnippetHighlight(count: number, translationField?: string): SearchHighlight {
  return {
    fields: {
      annotatedText: { type: 'annotated', number_of_fragments: count, fragment_size: snippetSize },
      ...toTranslationHighlight(count, translationField),
    },
  };
}

/** What the index is asked for at most `count` snippets of the translation, when it has it, with its hits marked */
export function toTranslationHighlight(count: number, translationField?: string): Record<string, SearchHighlightField> {
  return translationField
    ? {
      [translationField]: {
        number_of_fragments: count, fragment_size: snippetSize, pre_tags: [hitStart], post_tags: [hitEnd],
        max_analyzed_offset: maxMarkedTranslation,
      },
    }
    : {};
}

/** A snippet of the text of a document that matches the search */
export type Snippet = {
  text: string;
  // The parts of the text that the search found, in the order of the text
  hits: Offsets[];
  // The page of the scan that its first hit is on, as the address of the viewer has it ("0647"),
  // when that is known
  page?: string;
  // From the English translation of the document, and not from its text
  isTranslation?: boolean;
};

/** The snippets of a document: the first of them, and how many there are in all */
export type DocumentSnippets = {
  snippets: Snippet[];
  total: number;
  // How many hits all the snippets have together: the words that are marked, which the viewer
  // counts. A snippet can have more than one
  totalHits: number;
};
