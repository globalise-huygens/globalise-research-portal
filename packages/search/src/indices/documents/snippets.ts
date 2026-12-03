import type { SearchHighlight } from '@elastic/elasticsearch/lib/api/types';

/** How many snippets of a document a result shows before it is asked for more */
export const shownSnippets = 3;

/** How many snippets are added when more are asked for: a few at first, then more at a time */
export const moreSnippets = (listed: number) => (listed <= shownSnippets ? 10 : 50);

/**
 * How many snippets of a document are counted, and can be listed, at most. The longest document
 * has some 5,000 snippets for the most common word.
 */
export const maxSnippets = 10_000;

// What the index writes around a hit in the translation, which has no annotations to write it in:
// two characters that no text has
export const hitStart = '\uE000';
export const hitEnd = '\uE001';

/**
 * What the index is asked to mark, for at most `count` snippets of each text of a document: its
 * own text and, when the index has it, its English translation. The index marks each with the
 * part of the query that searches it, so the translation only for what is inside `translation:( … )`.
 */
export function toSnippetHighlight(count: number, translationField?: string): SearchHighlight {
  return {
    fields: {
      annotatedText: { type: 'annotated', number_of_fragments: count },
      ...(translationField && { [translationField]: { number_of_fragments: count, pre_tags: [hitStart], post_tags: [hitEnd] } }),
    },
  };
}

/** A part of the text of a snippet that the search found, that has annotations, or both */
export type SnippetMark = {
  start: number;
  end: number;
  isHit: boolean;
  // Its annotation types in the index: `Place`, `Payment`
  types: string[];
};

/** A snippet of the text of a document that matches the search */
export type Snippet = {
  text: string;
  // In the order of the text; they don't overlap
  marks: SnippetMark[];
  // The number of the scan that its first hit is on, when that is known
  scan?: string;
  // From the English translation of the document, and not from its text
  isTranslation?: boolean;
};

/** The snippets of a document: the first of them, and how many there are in all */
export type DocumentSnippets = {
  snippets: Snippet[];
  total: number;
};
