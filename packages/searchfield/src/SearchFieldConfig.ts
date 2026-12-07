import type { StyleSpec } from 'style-mod';
import type { EntityToken } from './entityToken';
import type { Typing } from './typing';
import type { QueryDiagnostic, QueryField, TreeQuery } from './lucene/ast/types';

type SearchFieldConfig = {
  query: string;
  enableHistory: boolean;
  enableLuceneQuerySyntax: boolean;
  defaultOperator: 'and' | 'or';
  // The fields of the query language; without them every `name:` is a field
  fields?: readonly QueryField[];
  // More problems of a query than the parser finds, such as a field that can't be searched yet
  validate?: (query: Query) => QueryDiagnostic[];
  // How long after the last key a new problem of the query is shown; 600 ms by default
  diagnosticsDelayMs?: number;
  // Attributes of the text box, such as its `aria-label`
  contentAttributes?: Record<string, string>;
  onSearch?: (query: Query) => void;
  onUpdate?: (state: UpdateState) => void;
  // Escape in the bar, when no suggestions are shown. True when the page used the key, for
  // example to close a menu of the bar: then the bar is not cleared
  onEscape?: () => boolean;
  theme?: {
    light?: ThemeConfig;
    dark?: ThemeConfig;
  };
  autocomplete?: AutocompleteConfig;
};
export default SearchFieldConfig;

export type Query = {
  source: string;
  lucene: string;
  query: TreeQuery | null;
  diagnostics: QueryDiagnostic[];
};

export type UpdateState = {
  // The text of the bar
  source: string;
  canUndo: boolean;
  canRedo: boolean;
  // The problems of the query that are shown in the bar
  diagnostics: QueryDiagnostic[];
};

export type ThemeConfig = {
  fontFamily?: string;
  fontFamilyAutocomplete?: string;
  entity?: { className?: string, style?: StyleSpec };
  icon?: { className?: string, style?: StyleSpec };
  cross?: { className?: string, style?: StyleSpec };
  // The default operator between two terms, shown as a word that is not part of the text
  implicitOperator?: { className?: string, style?: StyleSpec };
  // The underlined problems of the query
  error?: { className?: string, style?: StyleSpec };
  warning?: { className?: string, style?: StyleSpec };
  highlight?: HighlightConfig;
};

export type HighlightConfig = {
  // A word; `string` is a phrase
  word?: string;
  // The `*` and `?` of a word
  wildcard?: string;
  string?: string;
  operatorKeyword?: string;
  number?: string;
  modifier?: string;
  regexp?: string;
  escape?: string;
  paren?: string;
  function?: string;
  field?: string;
  separator?: string;
};

export type AutocompleteConfig = {
  // What to suggest for what is being typed, or for the suggestion that was opened. `signal` is
  // aborted when the answer is no longer wanted. Null or no options: no list
  suggest: (request: SuggestionRequest, signal: AbortSignal) => Promise<Suggestions | null>;
  // How long after the last key the suggestions are asked for; 150 ms by default
  debounceMs?: number;
  // The icon of a suggestion, by its type
  icon?: (type: string) => SVGElement | undefined | null;
  token?: {
    color?: (entityToken: EntityToken) => string | undefined | null;
    icon?: (entityToken: EntityToken) => SVGElement | undefined | null;
    // A click on a pill, or Alt+↓ with the cursor next to it. With it, a pill shows that it can be clicked
    onOpen?: (pill: OpenedEntity) => void;
  };
};

// A pill that was opened: what it is, where it is in the text of the bar, and where its left side
// is on the screen
export type OpenedEntity = {
  token: EntityToken;
  from: number;
  to: number;
  left: number;
};

export type SuggestionRequest = {
  typing: Typing;
  // The key of the suggestion that was opened with → or its button (`Suggestion.opens`), or with ←
  // (`Suggestion.parent`)
  open?: string;
  // How many times a longer list was asked for, with a suggestion that picks `more`; 0 at first
  more: number;
};

export type Suggestions = {
  // Where the text starts that a picked suggestion replaces; by default all that is being typed
  from?: number;
  options: Suggestion[];
};

export type Suggestion = {
  label: string;
  // Next to the label, such as how much a search for it finds
  detail?: string;
  // Under the label, such as where it sits in a hierarchy
  note?: string;
  // The heading of the group it is listed in. Groups and suggestions keep the order they are given in
  section?: string;
  // For its icon
  type?: string;
  // What picking it does: search the query as it is; write a text in place of what is typed, and
  // maybe go on with the suggestions for what follows; write a pill; or ask for a longer list
  // for what is typed, which takes the place of this one
  pick:
    | { do: 'search' }
    | { do: 'write'; text: string; thenSuggest?: boolean }
    | { do: 'pill' } & EntityToken
    | { do: 'more' };
  // A suggestion in a hierarchy: the key to ask for what is below it (→), and for what is above
  // it (←). An empty `parent` goes back to the list for what is typed
  opens?: string;
  parent?: string;
  // A suggestion in a tree: how many levels it is indented, and whether it is the one that the
  // tree is shown around
  depth?: number;
  isCurrent?: boolean;
};
