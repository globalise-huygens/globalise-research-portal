/** How many snippets of a document a result shows before it is asked for more */
export const shownSnippets = 3;

/** How many snippets are added when more are asked for: a few at first, then more at a time */
export const moreSnippets = (listed: number) => (listed <= shownSnippets ? 10 : 50);

/**
 * How many snippets of a document are counted, and can be listed, at most. The longest document
 * has some 5,000 snippets for the most common word.
 */
export const maxSnippets = 10_000;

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
};

/** The snippets of a document: the first of them, and how many there are in all */
export type DocumentSnippets = {
  snippets: Snippet[];
  total: number;
};
