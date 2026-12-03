/** How many snippets of a document a result shows before it is asked for more */
export const shownSnippets = 3;

/** How many snippets are added when more are asked for: a few at first, then more at a time */
export const moreSnippets = (listed: number) => (listed <= shownSnippets ? 10 : 50);

/**
 * How many snippets of a document are counted, and can be listed, at most. The longest document
 * has some 5,000 snippets for the most common word.
 */
export const maxSnippets = 10_000;

/** A snippet of the text of a document that matches the search */
export type Snippet = {
  // The text as the index gives it: with its annotations and its hits marked
  text: string;
  // The number of the scan that its first hit is on, when that is known
  scan?: string;
};

/** The snippets of a document: the first of them, and how many there are in all */
export type DocumentSnippets = {
  snippets: Snippet[];
  total: number;
};
