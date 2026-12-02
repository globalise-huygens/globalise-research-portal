import type { SyntaxNode, Tree } from '@lezer/common';
import type { QueryDiagnostic } from './types';

// The places where the query doesn't follow the grammar, each with a short message that says what
// to do. Lezer marks them with error nodes while it carries on reading the rest of the query.
export default function syntaxDiagnostics(source: string, tree: Tree): QueryDiagnostic[] {
  const diagnostics: QueryDiagnostic[] = [];
  const add = (diagnostic: QueryDiagnostic) => {
    if (!diagnostics.some(({ from, message }) => from === diagnostic.from && message === diagnostic.message)) {
      diagnostics.push(diagnostic);
    }
  };

  tree.iterate({
    enter: ({ node }) => {
      if (node.name === 'Group' && !isClosed(node)) {
        add({ from: node.from, to: node.from + 1, severity: 'error', message: 'This bracket is not closed.' });
      } else if (node.type.isError) {
        const problem = describe(source, node);
        if (problem) {add(problem);}
      }
    },
  });

  return diagnostics;
}

function describe(source: string, error: SyntaxNode): QueryDiagnostic | null {
  const text = source.slice(error.from, error.to);
  const at = (message: string, from = error.from, to = error.to): QueryDiagnostic => ({ from, to, severity: 'error', message });
  // The rest of the query is read as if the character wasn't there, so the words are still searched
  const ignored = (message: string): QueryDiagnostic => ({ from: error.from, to: error.from + 1, severity: 'warning', message });

  // An empty error node stands before what follows; only a quote or slash there is the problem itself
  const next = source[error.from];
  const first = text ? text[0] : next === '"' || next === '/' ? next : undefined;
  const functionName = enclosingFunction(source, error);
  if (text === ',') {
    return functionName
      ? at(`${functionName}( … ) is missing a term before this comma.`)
      : ignored('This comma is ignored; the words around it are searched.');
  }
  if (first === '/' && text.length <= 1) {
    return ignored('This / is ignored. For a regular expression, put a second / after it, as in /pa+rd/. To search for a /, write \\/.');
  }
  switch (first) {
    case ')':
      return at('This bracket has no opening bracket.', error.from, error.from + 1);
    case '"':
      return at('This quote is not closed.', error.from, error.from + 1);
    case '/':
      return at('This regular expression is not closed: end it with /. To search for a /, write \\/.', error.from, error.from + 1);
  }

  if (text === 'AND' || text === 'OR') {return at(`Put a term before ${text}.`);}

  if (text) {
    return functionName
      ? at(separateWithCommas(functionName, text))
      : at(`“${text}” can’t be read here.`);
  }

  // Nothing where something should be: say what it is missing from
  const before = error.prevSibling;
  const parent = error.parent;
  if (before && ['And', 'Or', 'Not', 'NotIn'].includes(before.name)) {
    return at(`Put a term after ${source.slice(before.from, before.to)}.`, before.from, before.to);
  }
  if (parent?.name === 'FieldClause') {
    return at(`Put a value after “${source.slice(parent.from, error.from).trim()}”, as in place:Batavia.`, parent.from, error.from);
  }
  if (functionName && parent?.name === 'FunctionCall' && before) {
    return at(`${functionName}( … ) is missing a term after “${source.slice(before.from, before.to)}”.`, before.from, before.to);
  }
  if (functionName) {
    const word = /^\S+/.exec(source.slice(error.from))?.[0] ?? '';
    return at(separateWithCommas(functionName, word), error.from, error.from + word.length);
  }
  if (parent?.name === 'Group' && !isClosed(parent)) {return null;}

  return at('The query ends too early.', error.from, error.from);
}

function separateWithCommas(functionName: string, word: string): string {
  return `The terms of ${functionName}( … ) are separated by commas. Put a comma before “${word}”, or brackets around terms that belong together.`;
}

// The name of the function whose arguments the node is directly part of: `near`, `containing` or `notcontaining`
function enclosingFunction(source: string, node: SyntaxNode): string | undefined {
  for (let parent = node.parent; parent; parent = parent.parent) {
    if (parent.name === 'FunctionCall') {
      const name = parent.firstChild;
      return name ? source.slice(name.from, name.to) : undefined;
    }
    if (parent.name !== 'Expression') {return undefined;}
  }
  return undefined;
}

function isClosed(group: SyntaxNode): boolean {
  for (let child = group.firstChild; child; child = child.nextSibling) {
    if (child.name === ')') {return true;}
  }
  return false;
}
