import type { SyntaxNode, Tree } from '@lezer/common';
import { FieldList, isPositional } from './lucene/ast/fields';
import { parser } from './lucene/parser';
import type { QueryField } from './lucene/ast/types';

/**
 * What a query builder writes in the bar. An edit works on what is selected; without a selection
 * it writes at the cursor, after the word that the cursor is in.
 */
export type QueryEdit =
  // `name:` before the selection, which becomes its value, or at the cursor. With `brackets` the
  // value is between brackets: `translation:( … )`
  | { do: 'field'; name: string; brackets?: boolean }
  // A text before and after the selection, or both at the cursor with the cursor in between.
  // `selects` is the part of `after` that is selected once it is around a selection, to change it:
  // the 5 of `)~5`. With `asOne`, a selection of more than one term gets brackets, so that `before`
  // is about all of it: `NOT (a b)`
  | { do: 'wrap'; before: string; after?: string; selects?: string; asOne?: boolean }
  // A text after the selection or at the cursor. `glued`: right at the cursor and without a space
  // before it, for what is part of a word: `*`, `~1`
  | { do: 'append'; text: string; glued?: boolean }
  // An operator between the terms of the selection. After a single term, or at the cursor: the
  // operator, for the term that follows
  | { do: 'join'; operator: string };

// What an edit changes in the text, and the cursor or selection after it, as the editor takes them
export type QueryChange = {
  changes: { from: number; insert: string }[];
  selection: { anchor: number; head?: number };
};

type Range = { from: number; to: number };

export function toQueryChange(edit: QueryEdit, text: string, selection: Range, fields?: readonly QueryField[]): QueryChange {
  const selected = trim(text, selection);
  // Where the selection ends, without the spaces at its end; a cursor is where it is
  const cursor = selected?.to ?? selection.to;
  const tree = parser.parse(text);

  switch (edit.do) {
    case 'field': {
      const before = `${edit.name}:${edit.brackets ? '(' : ''}`;
      const after = edit.brackets ? ')' : '';
      const kind = new FieldList(fields).kindOf(edit.name);
      // A field that says something about the whole document can't be inside `( … )~N`
      const outside = kind && !isPositional(kind) ? findEndOfProximity(tree, cursor) : undefined;
      return writeAround(text, selected ?? at(outside ?? toEndOfWord(tree, cursor)), before, after);
    }
    case 'wrap': {
      const asOne = edit.asOne && selected && !isOneClause(text, selected);
      const before = `${edit.before}${asOne ? '(' : ''}`;
      const after = `${asOne ? ')' : ''}${edit.after ?? ''}`;
      return writeAround(text, selected ?? at(toEndOfWord(tree, cursor)), before, after, selected ? edit.selects : undefined);
    }
    case 'append':
      return edit.glued
        ? { changes: [{ from: cursor, insert: edit.text }], selection: { anchor: cursor + edit.text.length } }
        : writeAfter(text, selected ? cursor : toEndOfWord(tree, cursor), `${edit.text} `);
    case 'join': {
      const operator = `${edit.operator} `;
      const terms = selected ? getTerms(text, selected) : [];
      if (!selected || terms.length < 2) {
        return writeAfter(text, selected ? cursor : toEndOfWord(tree, cursor), operator);
      }
      const changes = terms.slice(1).map((term) => ({ from: term.from, insert: operator }));
      return { changes, selection: { anchor: selected.to + changes.length * operator.length } };
    }
  }
}

const at = (position: number): Range => ({ from: position, to: position });

// The selection without the spaces around it; null for a cursor, and for a selection of spaces
function trim(text: string, { from, to }: Range): Range | null {
  const selected = text.slice(from, to);
  const start = from + selected.length - selected.trimStart().length;
  return selected.trim() === '' ? null : { from: start, to: start + selected.trim().length };
}

// `before` and `after` around a range, with a space where they would run into the text next to
// them. The cursor goes between the two, after what they are around
function writeAround(text: string, { from, to }: Range, before: string, after: string, selects?: string): QueryChange {
  const lead = needsSpaceBefore(text, from) ? ' ' : '';
  // At a cursor, what follows is another term, also after a field that waits for its value
  const trail = (from === to || after !== '') && needsSpaceAfter(text, to) ? ' ' : '';
  const inside = to + lead.length + before.length;
  const selectsAt = selects ? after.indexOf(selects) : -1;
  return {
    changes: [{ from, insert: `${lead}${before}` }, { from: to, insert: `${after}${trail}` }],
    selection: selectsAt < 0
      ? { anchor: inside }
      : { anchor: inside + selectsAt, head: inside + selectsAt + selects!.length },
  };
}

// A text that ends in a space at a place, with the cursor after it
function writeAfter(text: string, position: number, written: string): QueryChange {
  const lead = needsSpaceBefore(text, position) ? ' ' : '';
  return {
    changes: [{ from: position, insert: `${lead}${written}` }],
    selection: { anchor: position + lead.length + written.length },
  };
}

// No space at the start of the text, after a space or an opening bracket, or after the `:` of a field
function needsSpaceBefore(text: string, position: number): boolean {
  return position > 0 && !/[\s(:]/.test(text.charAt(position - 1));
}

function needsSpaceAfter(text: string, position: number): boolean {
  return position < text.length && !/[\s)]/.test(text.charAt(position));
}

// The terms of a selection that follow each other: each is a word, a phrase, a pill, a group, or
// terms with an operator between them
function getTerms(text: string, { from, to }: Range): Range[] {
  return parser.parse(text.slice(from, to)).topNode.getChildren('Expression')
    .map((term) => ({ from: from + term.from, to: from + term.to }));
}

// Whether a selection is one word, phrase, pill or group. Anything else needs brackets to be read as one
function isOneClause(text: string, selection: Range): boolean {
  const terms = parser.parse(text.slice(selection.from, selection.to)).topNode.getChildren('Expression');
  return terms.length === 1 && terms[0].firstChild?.name === 'Clause';
}

// The end of the word, phrase or pill that a position is in. Between brackets a position stays
// where it is, and so it does at the start or the end of a word
function toEndOfWord(tree: Tree, position: number): number {
  for (let node: SyntaxNode | null = tree.resolveInner(position, -1); node; node = node.parent) {
    if (node.name === 'Clause' && node.from < position && position < node.to) {
      return isBetweenBrackets(findGroup(node), position) ? position : node.to;
    }
  }
  return position;
}

// The brackets of a clause that has them: a group, the value of a field, the terms of a function
function findGroup(clause: SyntaxNode): SyntaxNode | null {
  const primitive = clause.getChild('Primitive')?.firstChild;
  return primitive?.name === 'FieldClause' ? primitive.getChild('Group') : primitive ?? null;
}

function isBetweenBrackets(group: SyntaxNode | null, position: number): boolean {
  const open = group?.getChild('(');
  const close = group?.getChild(')');
  return Boolean(open) && open!.to <= position && (!close || position <= close.from);
}

// The end of the outermost `( … )~N` with a position between its brackets
function findEndOfProximity(tree: Tree, position: number): number | undefined {
  let end: number | undefined;
  for (let node: SyntaxNode | null = tree.resolveInner(position, -1); node; node = node.parent) {
    if (node.name === 'Group' && node.getChild('Proximity') && isBetweenBrackets(node, position)) {
      end = node.to;
    }
  }
  return end;
}
