import type { SearchHighlight, SearchHighlightField } from '@elastic/elasticsearch/lib/api/types';
import type { Offsets } from '@knaw-huc/faceted-search-react';

/** How many snippets of a document a result shows before it is asked for more */
export const shownSnippets = 3;

/** How many snippets are added when more are asked for: a few at first, then more at a time */
export const moreSnippets = (listed: number) => (listed <= shownSnippets ? 10 : 50);

/**
 * How many snippets of a document are counted, and can be listed, at most. The longest document
 * has some 5,000 snippets for the most common word.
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

// At most `count` snippets of the translation, when the index has it, with its hits marked
function toTranslationHighlight(count: number, translationField?: string): Record<string, SearchHighlightField> {
  return translationField
    ? { [translationField]: { number_of_fragments: count, fragment_size: snippetSize, pre_tags: [hitStart], post_tags: [hitEnd] } }
    : {};
}

/**
 * What the index is asked to mark for the snippets of one document: every hit in all of its
 * text, which the snippets are then cut from, and the snippets of its English translation, when
 * the index has it, as the index cuts them.
 */
export function toDocumentHighlight(translationField?: string): SearchHighlight {
  return {
    fields: {
      annotatedText: { type: 'annotated', number_of_fragments: 0 },
      ...toTranslationHighlight(maxSnippets, translationField),
    },
  };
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
};
