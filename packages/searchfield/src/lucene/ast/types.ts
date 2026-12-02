export type SourceSpan = {
  from: number;
  to: number;
};

export type ASTBase = {
  span: SourceSpan;
  raw?: string;
  boost?: number;
};

export type TreeQuery =
    | BooleanQuery
    | NotQuery
    | TermQuery
    | PhraseQuery
    | RegexQuery
    | PrefixWildcardQuery
    | WildcardQuery
    | FuzzyQuery
    | EntityQuery
    | FieldQuery
    | AnyQuery
    | YearQuery
    | ProximityQuery
    | NotInQuery
    | ContainmentQuery
    | NearQuery;

export type BooleanQuery = {
  type: 'and' | 'or';
  clauses: TreeQuery[];
} & ASTBase;

export type NotQuery = {
  type: 'not';
  clause: TreeQuery;
} & ASTBase;

export type TermQuery = {
  type: 'term';
  value: string;
} & ASTBase;

export type PhraseQuery = {
  type: 'phrase';
  value: string;
  proximity?: number;
} & ASTBase;

export type RegexQuery = {
  type: 'regex';
  value: string;
} & ASTBase;

// `slav*`: the value is the text before the `*`
export type PrefixWildcardQuery = {
  type: 'prefix-wildcard';
  value: string;
} & ASTBase;

// `*javaans*`, `j?cob`: the value is the pattern, with `\*`, `\?` and `\\` for a literal `*`, `?` and `\`
export type WildcardQuery = {
  type: 'wildcard';
  value: string;
} & ASTBase;

export type FuzzyQuery = {
  type: 'fuzzy';
  value: string;
  distance?: number;
} & ASTBase;

// A picked suggestion, `@{person|<id>|Hendrick Swaardecroon}`: a specific object. `field` is the
// field of `entityType` in the field list, when there is one
export type EntityQuery = {
  type: 'entity';
  entityType: string;
  id: string;
  label: string;
  field?: string;
} & ASTBase;

// `person:adriaan`, `event:Payment`, `title:missive`, `translation:( … )`
export type FieldQuery = {
  type: 'field';
  field: string;
  clause: TreeQuery;
} & ASTBase;

// `ship:*`: any annotation of this kind, or, for `translation:*`, any document with a translation
export type AnyQuery = {
  type: 'any';
  field: string;
} & ASTBase;

// `year:1680` and `year:1680-1690`, for a field of kind 'year'
export type YearQuery = {
  type: 'year';
  field: string;
  from: number;
  to: number;
} & ASTBase;

// `( … )~N`: the clauses within N words of each other
export type ProximityQuery = {
  type: 'proximity';
  clauses: TreeQuery[];
  distance: number;
} & ASTBase;

// `batavia NOT IN place:*`: the clause where it is not part of the container
export type NotInQuery = {
  type: 'not-in';
  clause: TreeQuery;
  container: TreeQuery;
} & ASTBase;

// The older `containing(type:person, adriaan)` and `notcontaining(…)`
export type ContainmentQuery = {
  type: 'containing' | 'notcontaining';
  container: TreeQuery;
  clause: TreeQuery;
} & ASTBase;

// The older `near(a, b, 5)`
export type NearQuery = {
  type: 'near';
  clauses: TreeQuery[];
  distance: number;
} & ASTBase;

// A problem in the query, at a place in the source. An error means the query can't be searched as
// written; a warning that it is searched, but differently from how it reads
export type QueryDiagnostic = {
  from: number;
  to: number;
  severity: 'error' | 'warning';
  message: string;
};

// What a field means to the parser. Positional kinds (object, property, category, concept) are
// annotations at the positions of their words, so they can be near other words and be the right side
// of NOT IN. The others say something about the whole document. A field of kind 'year' takes a year
// or a range; 'translation' takes a search in the English translation; 'region' (header, margin,
// main text) is recognised to say that it can't be searched.
export type FieldKind = 'object' | 'property' | 'category' | 'concept' | 'metadata' | 'year' | 'translation' | 'region';

export type QueryField = {
  name: string;
  aliases?: readonly string[];
  kind: FieldKind;
};
