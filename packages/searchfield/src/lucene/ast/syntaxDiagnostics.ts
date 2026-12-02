import type { SyntaxNode, Tree } from '@lezer/common';
import type { QueryDiagnostic } from './types';

// The places where the query doesn't follow the grammar, each with a short message that says what
// to do. Lezer marks them with error nodes while it carries on reading the rest of the query.
export default function syntaxDiagnostics(source: string, tree: Tree): QueryDiagnostic[] {
  const diagnostics: QueryDiagnostic[] = [];
  const add = (from: number, to: number, message: string) => {
    if (!diagnostics.some((diagnostic) => diagnostic.from === from && diagnostic.message === message))
    {diagnostics.push({ from, to, severity: 'error', message });}
  };

  tree.iterate({
    enter: ({ node }) => {
      if (node.name === 'Group' && !isClosed(node)) {
        add(node.from, node.from + 1, 'This bracket is not closed.');
      } else if (node.type.isError) {
        const problem = describe(source, node);
        if (problem) {add(problem.from, problem.to, problem.message);}
      }
    },
  });

  return diagnostics;
}

type Problem = { from: number, to: number, message: string };

function describe(source: string, error: SyntaxNode): Problem | null {
  const text = source.slice(error.from, error.to);
  const at = (message: string, from = error.from, to = error.to): Problem => ({ from, to, message });

  // An empty error node stands before what follows; only a quote or slash there is the problem itself
  const next = source[error.from];
  switch (text ? text[0] : next === '"' || next === '/' ? next : undefined) {
    case ')':
      return at('This bracket has no opening bracket.', error.from, error.from + 1);
    case '"':
      return at('This quote is not closed.', error.from, error.from + 1);
    case '/':
      return at('This regular expression is not closed: end it with /. To search for a /, write \\/.', error.from, error.from + 1);
  }

  if (text === 'AND' || text === 'OR') {return at(`Put a term before ${text}.`);}
  if (text) {return at(`“${text}” can’t be read here.`);}

  // Nothing where something should be: say what it is missing from
  const before = error.prevSibling;
  const parent = error.parent;
  if (before && ['And', 'Or', 'Not', 'NotIn'].includes(before.name)) {
    return at(`Put a term after ${source.slice(before.from, before.to)}.`, before.from, before.to);
  }
  if (parent?.name === 'FieldClause') {
    return at(`Put a value after “${source.slice(parent.from, error.from).trim()}”, as in place:Batavia.`, parent.from, error.from);
  }
  if (parent?.name === 'Group' && !isClosed(parent)) {return null;}

  return at('The query ends too early.', error.from, error.from);
}

function isClosed(group: SyntaxNode): boolean {
  for (let child = group.firstChild; child; child = child.nextSibling) {
    if (child.name === ')') {return true;}
  }
  return false;
}
