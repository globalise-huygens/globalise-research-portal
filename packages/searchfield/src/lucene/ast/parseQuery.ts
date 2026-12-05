import { entityTokenExactRegex } from '../../entityToken';
import syntaxDiagnostics from './syntaxDiagnostics';
import validateQuery from './validateQuery';
import { FieldList } from './fields';
import type { SyntaxNode, Tree } from '@lezer/common';
import type {
  ASTBase,
  TreeQuery,
  BooleanQuery,
  QueryDiagnostic,
  QueryField,
} from './types';

export type ParseOptions = {
  defaultOperator?: 'and' | 'or';
  // The fields the query may use. Without a list, every `name:` is a field, used as written.
  fields?: readonly QueryField[];
};

export type ParseResult = {
  query: TreeQuery | null;
  diagnostics: QueryDiagnostic[];
};

// Turns the syntax tree of lucene.grammar into a query tree. Every problem is reported as a diagnostic,
// so the search bar can say what is wrong (task 4); parts that can't be read are left out of the query.
export default function parseQuery(source: string, tree: Tree, options: ParseOptions = {}): ParseResult {
  const fields = new FieldList(options.fields);
  const builder = new QueryBuilder(source, options.defaultOperator ?? 'and', fields);
  const query = builder.sequence(childrenNamed(tree.topNode, 'Expression'));

  const diagnostics = [
    ...syntaxDiagnostics(source, tree),
    ...builder.diagnostics,
    ...(query ? validateQuery(query, fields) : []),
  ].sort((a, b) => a.from - b.from);

  return { query, diagnostics };
}

// What the search server takes: a word can differ two letters at most, and a distance or a boost
// beyond these is a slip of the hand. Without the limits such a query fails at the server
const maxFuzzyDistance = 2;
const maxDistance = 1000;
const maxBoost = 1000;

// A query without its place in the source; distributive, so each type keeps its own properties
type QueryValue = TreeQuery extends infer T ? T extends TreeQuery ? Omit<T, keyof ASTBase> : never : never;

class QueryBuilder {
  readonly diagnostics: QueryDiagnostic[] = [];

  constructor(
    private readonly source: string,
    private readonly defaultOperator: 'and' | 'or',
    private readonly fields: FieldList,
  ) {}

  // Expressions next to each other, joined by the default operator
  sequence(nodes: SyntaxNode[]): TreeQuery | null {
    return this.join(this.expressions(nodes));
  }

  // The expressions that can be read; one that can't is left out, with its diagnostic
  private expressions(nodes: SyntaxNode[]): TreeQuery[] {
    const queries = nodes.map((node) => this.expression(node));
    queries.forEach((query, at) => this.checkOperatorWord(query, queries[at - 1], queries[at + 1]));
    return queries.filter(isQuery);
  }

  // `or`, `and` and `not` are operators in capitals only; in small letters they are words, which
  // are searched. Where such a word stands as the operator would, the bar says so: between two
  // terms, and for `not` before one
  private checkOperatorWord(query: TreeQuery | null, before: TreeQuery | null | undefined, after: TreeQuery | null | undefined) {
    if (query?.type !== 'term' || query.boost !== undefined) {return;}

    const word = query.value.toLowerCase();
    const advice = operatorWords[word];
    if (advice && after && (before || word === 'not')) {
      this.diagnostics.push({ ...query.span, severity: 'warning', message: `“${query.value}” is searched as a word. ${advice}` });
    }
  }

  private join(clauses: TreeQuery[]): TreeQuery | null {
    if (clauses.length === 0) {return null;}

    return clauses.length === 1 ? clauses[0] : this.combine(this.defaultOperator, clauses);
  }

  // A clause, or two expressions around an operator: `a AND b`, `NOT a`, `a NOT IN b`
  private expression(node: SyntaxNode): TreeQuery | null {
    const children = namedChildren(node);
    const operator = children.find((child) => operators.includes(child.name));
    if (!operator) {
      const clause = childNamed(node, 'Clause');
      return clause ? this.clause(clause) : null;
    }

    // An operand that can't be read is already reported as a syntax error; keep what can be read
    const [left, right] = childrenNamed(node, 'Expression').map((child) => this.expression(child));
    switch (operator.name) {
      case 'Not':
        return left ? this.withBase({ type: 'not', clause: left }, node) : null;
      case 'NotIn':
        return left && right
          ? this.withBase({ type: 'not-in', clause: left, container: this.bareField(right) }, node)
          : left ?? null;
      default:
        return left && right
          ? this.combine(operator.name === 'And' ? 'and' : 'or', [left, right])
          : left ?? right ?? null;
    }
  }

  // One term of the query, with its boost when it has one: `peper^2`
  private clause(node: SyntaxNode): TreeQuery | null {
    const primitive = childNamed(node, 'Primitive');
    const child = primitive && namedChildren(primitive)[0];
    const query = child ? this.primitive(child) : null;
    const boost = childNamed(node, 'Boost');
    if (!query || !boost) {return query;}

    const factor = Number(this.text(boost).slice(1));
    if (factor > maxBoost) {
      this.error(boost, `A boost can be ${maxBoost} at most, as in peper^2.`);
      return query;
    }
    return {
      ...query,
      boost: factor,
      span: { from: query.span.from, to: node.to },
      raw: this.source.slice(query.span.from, node.to),
    };
  }

  // A term by the kind of node that the grammar gives it
  private primitive(node: SyntaxNode): TreeQuery | null {
    switch (node.name) {
      case 'TermClause':
        return this.termClause(node);
      case 'PhraseClause':
        return this.phraseClause(node);
      case 'Regex':
        return this.regex(node);
      case 'Group':
        return this.group(node);
      case 'EntityToken':
        return this.entity(node);
      case 'FieldClause':
        return this.fieldClause(node);
      case 'FunctionCall':
        return this.functionCall(node);
      default:
        return null;
    }
  }

  // A word: plain, with wildcards (`slav*`), or fuzzy (`timmerman~1`)
  private termClause(node: SyntaxNode): TreeQuery | null {
    const term = childNamed(node, 'Term');
    if (!term) {return null;}

    const word = readWord(this.withoutSign(term));
    if (word.type === 'wildcard' && isBareWildcard(word.value)) {
      this.error(term, 'Add letters to the wildcard, as in slav*.');
      return null;
    }
    const fuzzy = childNamed(node, 'Fuzzy');
    if (!fuzzy) {return this.withBase(word, node);}

    if (word.type !== 'term') {
      this.error(fuzzy, 'A word with a wildcard can’t also be fuzzy (~).');
      return this.withBase(word, term);
    }
    const distance = this.distance(fuzzy);
    if (distance !== undefined && distance > maxFuzzyDistance) {
      this.error(fuzzy, `A word can differ ${maxFuzzyDistance} letters at most: write ~1 or ~2.`);
      return this.withBase(word, term);
    }
    return this.withBase({ type: 'fuzzy', value: word.value, ...(distance !== undefined ? { distance } : {}) }, node);
  }

  // `-word` and `+word` leave a word out or ask for it in other search engines. Here the sign is
  // not read, so the word is searched: the opposite of what `-word` means there. The text of a
  // word without such a sign, with a notice. The sign is taken off, because a word with a
  // wildcard or a `~` is searched as it is written, and no word of the index starts with a sign.
  // A number keeps its sign: `-5` is a number
  private withoutSign(term: SyntaxNode): string {
    const text = this.text(term);
    const [, sign, word] = /^([-+])(.*\p{L}.*)$/u.exec(text) ?? [];
    if (sign === '-') {
      this.warning(term, `The - before “${word}” is ignored: the word is searched. To leave it out, write NOT ${word}.`);
    } else if (sign === '+') {
      this.warning(term, `The + before “${word}” is ignored: every word of a query has to be found already.`);
    }
    return sign ? word : text;
  }

  // A phrase in quotes, with the number of words its words may be apart: `"slaven Batavia"~5`
  private phraseClause(node: SyntaxNode): TreeQuery | null {
    const phrase = childNamed(node, 'Phrase');
    if (!phrase) {return null;}

    const value = unescape(this.text(phrase).slice(1, -1));
    const proximity = childNamed(node, 'Proximity');
    if (!proximity) {return this.withBase({ type: 'phrase', value }, node);}

    const distance = this.distance(proximity);
    if (distance === undefined) {
      this.error(proximity, 'Say how many words apart, as in "slaven Batavia"~5.');
      return this.withBase({ type: 'phrase', value }, phrase);
    }
    if (this.isTooFar(proximity, distance)) {return this.withBase({ type: 'phrase', value }, phrase);}

    return this.withBase({ type: 'phrase', value, proximity: distance }, node);
  }

  private regex(node: SyntaxNode): TreeQuery | null {
    // Two slashes with nothing between them, as in a pasted address: a regular expression that
    // finds nothing
    if (this.text(node) === '//') {
      this.warning(node, 'This // is ignored; the words around it are searched.');
      return null;
    }
    // `12/3/1700` is not meant as a regular expression between two numbers
    if (/[\p{L}\p{N}]/u.test(this.source[node.from - 1] ?? '')) {
      this.warning(node, `“${this.text(node)}” is read as a regular expression. To search for a /, write \\/.`);
    }
    // Keep the escapes of the regular expression itself (`\d`); only `\/` is the grammar's own
    const value = this.text(node).slice(1, -1).replace(/\\\//g, '/');
    if (isBareRegex(value)) {
      this.error(node, 'Add letters to the regular expression, as in /pa+rd/.');
      return null;
    }
    return this.withBase({ type: 'regex', value }, node);
  }

  // Brackets: `( … )` groups its terms, `( … )~N` asks for them near each other
  private group(node: SyntaxNode): TreeQuery | null {
    const expressions = childrenNamed(node, 'Expression');
    const clauses = this.expressions(expressions);
    const proximity = childNamed(node, 'Proximity');
    if (!proximity) {
      // A bracket that is not closed is reported as a syntax error
      if (expressions.length === 0 && this.text(node).endsWith(')')) {
        this.error(node, 'Put a term between the brackets.');
      }
      return this.join(clauses);
    }

    const distance = this.distance(proximity);
    if (distance === undefined) {
      this.error(proximity, 'Say how many words apart, as in ( … )~5.');
      return this.join(clauses);
    }
    if (this.isTooFar(proximity, distance)) {return this.join(clauses);}

    // `(a b)~5` and `(a AND b)~5` are the same: each term is one of the things to be near
    const terms = clauses.flatMap((clause) => (clause.type === 'and' && clause.boost === undefined ? clause.clauses : [clause]));
    if (terms.length < 2) {
      this.error(node, 'Put at least two terms in ( … )~N to search for them near each other.');
      return this.join(clauses);
    }
    return this.withBase({ type: 'proximity', clauses: terms, distance }, node);
  }

  // A picked suggestion, `@{field|id|label}`, with each part encoded as in a url
  private entity(node: SyntaxNode): TreeQuery | null {
    const match = entityTokenExactRegex.exec(this.text(node));
    if (!match) {return null;}

    try {
      const entityType = decodeURIComponent(match[1]);
      const field = this.fields.find(entityType)?.name;
      return this.withBase({
        type: 'entity',
        entityType,
        id: decodeURIComponent(match[2]),
        label: decodeURIComponent(match[3]),
        ...(field ? { field } : {}),
      }, node);
    } catch {
      this.error(node, 'This picked suggestion is damaged. Remove it and pick it again.');
      return null;
    }
  }

  // `field:value`. The field list says whether the name is a field, and of which kind
  private fieldClause(node: SyntaxNode): TreeQuery | null {
    const name = childNamed(node, 'Term');
    const value = node.lastChild;
    // A missing value is reported as a syntax error
    if (!name || !value || value.type.isError || value.name === ':') {return null;}

    const written = unescape(this.text(name));
    const field = this.fields.find(written);
    if (!field) {
      this.warning(name, `“${written}:” is not a field; searched as text.`);
      return this.asText(node, name, value);
    }

    if (value.name === 'TermClause' && this.text(value) === '*') {
      return this.withBase({ type: 'any', field: field.name }, node);
    }
    if (field.kind === 'year') {return this.year(node, field.name, value);}

    const clause = this.primitive(value);
    return clause ? this.withBase({ type: 'field', field: field.name, clause }, node) : null;
  }

  // `Comp:s` is not a field: search it the way it is written in the texts
  private asText(node: SyntaxNode, name: SyntaxNode, value: SyntaxNode): TreeQuery | null {
    const clause = this.primitive(value);
    if (!clause) {return null;}

    const prefix = unescape(this.text(name));
    switch (clause.type) {
      case 'term':
      case 'prefix-wildcard':
      case 'fuzzy':
        return { ...clause, value: `${prefix}:${clause.value}`, ...this.base(node) };
      case 'wildcard':
        return { ...clause, value: `${escapePattern(prefix)}:${clause.value}`, ...this.base(node) };
      default:
        return this.combine('and', [this.withBase({ type: 'term', value: prefix }, name), clause]);
    }
  }

  // The value of a field of years: `1680`, or `1680-1690`
  private year(node: SyntaxNode, field: string, value: SyntaxNode): TreeQuery | null {
    const match = /^(\d{1,4})(?:-(\d{1,4}))?$/.exec(this.text(value));
    if (!match) {
      this.error(value, `“${field}:” takes a year or a range of years, as in ${field}:1680 or ${field}:1680-1690.`);
      return null;
    }
    const from = Number(match[1]);
    const to = Number(match[2] ?? match[1]);
    if (from > to) {
      this.error(value, `Put the earlier year first, as in ${field}:${to}-${from}.`);
      return null;
    }
    return this.withBase({ type: 'year', field, from, to }, node);
  }

  // The bare field name in `batavia NOT IN place` means any annotation of that kind: `place:*`
  private bareField(container: TreeQuery): TreeQuery {
    if (container.type !== 'term') {return container;}

    const field = this.fields.find(container.value);
    if (!field) {return container;}

    const { span, raw, boost } = container;
    return { type: 'any', field: field.name, span, raw, ...(boost !== undefined ? { boost } : {}) };
  }

  // The functions of the earlier query language: near( … ), containing( … ), notcontaining( … )
  private functionCall(node: SyntaxNode): TreeQuery | null {
    // A missing ")" or argument is reported as a syntax error
    if (namedChildren(node).some((child) => child.type.isError)) {return null;}

    const name = this.text(childNamed(node, 'FunctionName') ?? node);
    const args = childrenNamed(node, 'Expression').map((child) => this.expression(child));
    if (!args.every(isQuery)) {return null;}

    if (name === 'near') {
      const last = args.at(-1);
      const distance = last?.type === 'term' && last.boost === undefined && /^\d+$/.test(last.value)
        ? Number(last.value)
        : undefined;
      if (args.length < 3 || distance === undefined) {
        this.error(node, 'near( … ) takes at least two terms and a distance, as in near(paard, zadel, 5).');
        return null;
      }
      if (this.isTooFar(node.lastChild?.prevSibling ?? node, distance)) {return null;}

      return this.withBase({ type: 'near', clauses: args.slice(0, -1), distance }, node);
    }

    if (name === 'containing' || name === 'notcontaining') {
      if (args.length !== 2) {
        this.error(node, `${name}( … ) takes two arguments, as in ${name}(type:place, batavia).`);
        return null;
      }
      return this.withBase({ type: name, container: args[0], clause: args[1] }, node);
    }

    return null;
  }

  // Clauses under one operator. A clause with the same operator is taken up in it: `a AND (b AND c)`
  // is three clauses, unless the inner one has a boost of its own
  private combine(type: 'and' | 'or', clauses: TreeQuery[]): BooleanQuery {
    const from = clauses[0].span.from;
    const to = clauses[clauses.length - 1].span.to;
    return {
      type,
      clauses: clauses.flatMap((clause) =>
        clause.type === type && clause.boost === undefined ? clause.clauses : [clause]),
      span: { from, to },
      raw: this.source.slice(from, to),
    };
  }

  // Whether a distance in words is more than the search takes; says so at the node of the distance
  private isTooFar(node: SyntaxNode, distance: number): boolean {
    if (distance <= maxDistance) {return false;}

    this.error(node, `Words can be ${maxDistance} words apart at most.`);
    return true;
  }

  // The number after a `~`, if any
  private distance(node: SyntaxNode): number | undefined {
    const digits = this.text(node).slice(1);
    return digits ? Number(digits) : undefined;
  }

  // A node of the query tree with its place in the source, which the diagnostics and the bar use
  private withBase(value: QueryValue, node: SyntaxNode): TreeQuery {
    return { ...value, ...this.base(node) };
  }

  private base(node: SyntaxNode): ASTBase {
    return { span: { from: node.from, to: node.to }, raw: this.text(node) };
  }

  private text(node: SyntaxNode): string {
    return this.source.slice(node.from, node.to);
  }

  private error(node: SyntaxNode, message: string) {
    this.diagnostics.push({ from: node.from, to: node.to, severity: 'error', message });
  }

  private warning(node: SyntaxNode, message: string) {
    this.diagnostics.push({ from: node.from, to: node.to, severity: 'warning', message });
  }
}

const operators = ['And', 'Or', 'Not', 'NotIn'];

// What to write instead of an operator in small letters
const operatorWords: Record<string, string | undefined> = {
  or: 'For either of two terms, write OR in capitals.',
  and: 'Terms next to each other are all searched already; the operator is AND in capitals.',
  not: 'To leave a term out, write NOT in capitals.',
};

/**
 * Whether the pattern of a wildcard is wildcards alone, as `*` and `??` are: it matches every word
 * of an index, which no search is meant to ask for.
 */
export function isBareWildcard(pattern: string): boolean {
  return !/[^*?]/.test(pattern);
}

/**
 * Whether a regular expression is "any character" and how often alone, as `.*`, `.+` and `.{0,}`
 * are: what `*` is for a wildcard. It matches every word of an index. An expression with
 * anything else in it says something of the words to find: `.*-.*`, `=`, `\d+`.
 */
export function isBareRegex(pattern: string): boolean {
  return /^(?:[.*+?]|\{\d*,?\d*\})*$/.test(pattern);
}

type Word = { type: 'term' | 'prefix-wildcard' | 'wildcard', value: string };

// A word as written, with `*` and `?` as wildcards unless escaped: `slav*` is a prefix, `*javaans*`
// and `j?cob` are patterns, anything else is a plain term
function readWord(raw: string): Word {
  let text = '';
  let pattern = '';
  const wildcards: number[] = [];
  for (let i = 0; i < raw.length; i++) {
    let character = raw[i];
    if (character === '\\') {
      character = raw[++i];
      text += character;
      pattern += escapePattern(character);
    } else if (character === '*' || character === '?') {
      wildcards.push(text.length);
      pattern += character;
    } else {
      text += character;
      pattern += character;
    }
  }

  if (wildcards.length === 0) {return { type: 'term', value: text };}

  const isPrefix = text.length > 0 && wildcards.length === 1 && raw.endsWith('*') && wildcards[0] === text.length;
  return isPrefix ? { type: 'prefix-wildcard', value: text } : { type: 'wildcard', value: pattern };
}

const unescape = (value: string) => value.replace(/\\([\s\S])/g, '$1');

// A literal text inside a wildcard pattern
export const escapePattern = (value: string) => value.replace(/[*?\\]/g, '\\$&');

const isQuery = (query: TreeQuery | null | undefined): query is TreeQuery => !!query;

// The children of a node of the syntax tree that the grammar names: not brackets and other punctuation
function namedChildren(node: SyntaxNode): SyntaxNode[] {
  const result: SyntaxNode[] = [];
  for (let child = node.firstChild; child; child = child.nextSibling) {
    if (!child.type.isAnonymous) {result.push(child);}
  }

  return result;
}

function childrenNamed(node: SyntaxNode, name: string): SyntaxNode[] {
  return namedChildren(node).filter((child) => child.name === name);
}

function childNamed(node: SyntaxNode, name: string): SyntaxNode | null {
  return namedChildren(node).find((child) => child.name === name) ?? null;
}
