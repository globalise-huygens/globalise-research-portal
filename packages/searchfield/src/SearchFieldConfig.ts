import type { StyleSpec } from 'style-mod';
import type { EntityToken } from './entityToken';
import type { QueryDiagnostic, QueryField, TreeQuery } from './lucene/ast/types';

type SearchFieldConfig<E extends object> = {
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
  theme?: {
    light?: ThemeConfig;
    dark?: ThemeConfig;
  };
  autocomplete?: AutocompleteConfig<E>;
};
export default SearchFieldConfig;

export type Query = {
  source: string;
  lucene: string;
  query: TreeQuery | null;
  diagnostics: QueryDiagnostic[];
};

export type UpdateState = {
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

export type AutocompleteConfig<E extends object> = {
  source: (query: string) => Promise<E[]>;
  minimumChars?: number;
  debounceMs?: number;
  id: keyof E | ((entity: E) => string);
  type: keyof E | ((entity: E) => string);
  label: keyof E | ((entity: E) => string);
  description: keyof E | ((entity: E) => string);
  icon?: (entity: E) => SVGElement | undefined | null;
  token?: {
    color?: (entityToken: EntityToken) => string | undefined | null;
    icon?: (entityToken: EntityToken) => SVGElement | undefined | null;
  };
};
