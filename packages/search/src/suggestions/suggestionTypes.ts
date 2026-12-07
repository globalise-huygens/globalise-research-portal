export type SuggestRequest = {
  // What is typed: one or more words, or the value after `field:`
  text: string;
  // The field whose value is typed, by its name in the field registry
  field?: string;
  // The concept or event to show the hierarchy around, in place of what matches the text
  open?: { field: string; id: string };
  // How many times a longer list was asked for: each is three times as long as the one before
  more?: number;
};

// A concept or event above another one
export type HierarchyNode = {
  id: string;
  label: string;
};

export type FoundSuggestion = {
  field: string;
  // A record or concept by its id in its index (`person:Person_26454`), an event type by its name,
  // an event category as `category:<key>`, and a value or title by itself
  id: string;
  // The preferred label
  label: string;
  // What to write after `field:` for a suggestion that is no record: an event, a title, a value.
  // Without it the suggestion is a record or concept, and becomes a pill
  value?: string;
  // Another label: the one that matched what was typed, or the one in the other language
  also?: string;
  // How many documents, and for a concept how many persons, a search for it finds
  documents?: number;
  persons?: number;
  // A concept that no document or person has: only the thesaurus knows it
  thesaurusOnly?: boolean;
  // Where a concept or event sits: its broader ones, one list per path, the top first
  paths?: HierarchyNode[][];
  // For an event type: whether it is a static event (a situation that holds) or a dynamic one
  // (which changes a situation)
  isState?: boolean;
  hasNarrower?: boolean;
};

export type SuggestionGroup = {
  field: string;
  suggestions: FoundSuggestion[];
};

// What is above and below a concept or event, each a suggestion of its own
export type Hierarchy = {
  of: FoundSuggestion;
  broader: FoundSuggestion[];
  narrower: FoundSuggestion[];
};

export type SuggestResponse = {
  // The part of the typed text that the groups are for: all of it, or only its last word
  text: string;
  groups: SuggestionGroup[];
  // Around the best match of a concept or event field, or around what was opened
  hierarchy?: Hierarchy;
  // A group is as long as was asked for, so there can be more: a longer list can be asked for
  hasMore?: boolean;
};

/** How many times a longer list can be asked for: a list is 9 times as long as the first then */
export const maxMore = 2;

export const noSuggestions = (text: string): SuggestResponse => ({ text, groups: [] });

// A text of one letter matches too much to be of help
export const minimumLength = 2;
