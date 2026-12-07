import type { SyntaxNode, Tree } from '@lezer/common';
import { FieldList, isPositional } from './lucene/ast/fields';
import { parser } from './lucene/parser';
import { endsWithTerm } from './typing';
import type { QueryField } from './lucene/ast/types';

/**
 * What a query builder writes in the bar. An edit works on what is selected; without a selection
 * it writes at the cursor, after the word that the cursor is in.
 */
export type QueryEdit =
  // `name:` before the selection, which becomes its value, or at the cursor. With `brackets` the
  // value is between brackets: `translation:( … )`. With `wildcards` it is between two `*`, for a
  // word anywhere in the value: `person:*pietersz*`. With `picksElsewhere` the value is picked
  // where the edit comes from, so the list of suggestions stays closed until something is typed
  | { do: 'field'; name: string; brackets?: boolean; wildcards?: boolean; picksElsewhere?: boolean }
  // A whole term as it is written, after the selection or at the cursor: `person:*`,
  // `event:Payment`, the text of a pill. `field` is the field that the term is of
  | { do: 'term'; text: string; field?: string }
  // A text before and after the selection, or both at the cursor with the cursor in between.
  // `selects` is the part of `after` that is selected once it is around a selection, to change it:
  // the 5 of `)~5`. With `asOne`, a selection of more than one term gets brackets, so that `before`
  // is about all of it: `NOT (a b)`. `asValue`: it can be the value of a field, as quotes can
  | { do: 'wrap'; before: string; after?: string; selects?: string; asOne?: boolean; asValue?: boolean }
  // A text after the selection or at the cursor: an operator that a field follows, `NOT IN`.
  // `glued`: right at the cursor and without a space before it, for what is part of a word: `*`, `~1`
  | { do: 'append'; text: string; glued?: boolean }
  // An operator between the terms of the selection. After a single term, or at the cursor: the
  // operator, for the term that follows
  | { do: 'join'; operator: string }
  // Takes `name:` away again where it still waits for its value, right before the cursor: for a
  // field that was chosen and is given up. A field with a value, and any other text, is left
  | { do: 'unfield'; name: string };

// What an edit changes in the text, and the cursor or selection after it, as the editor takes them
export type QueryChange = {
  changes: { from: number; to?: number; insert: string }[];
  selection: { anchor: number; head?: number };
  // Whether what is at the cursor then is to be picked: the value of a field, the field after NOT IN
  suggest: boolean;
};

type Range = { from: number; to: number };

export function toQueryChange(edit: QueryEdit, text: string, selection: Range, fields?: readonly QueryField[]): QueryChange {
  if (edit.do === 'unfield') {
    return removeWaitingField(edit.name, text, selection.to);
  }
  const selected = trim(text, selection);
  const waiting = selected || isValue(edit) ? null : findWaitingField(text, selection.to);
  return waiting ? replaceWaitingField(edit, text, waiting, fields) : toChange(edit, text, selected, selection.to, fields);
}

function toChange(
  edit: Exclude<QueryEdit, { do: 'unfield' }>, text: string, selected: Range | null, position: number, fields?: readonly QueryField[],
): QueryChange {
  // Where the selection ends, without the spaces at its end; a cursor is where it is
  const cursor = selected?.to ?? position;
  const tree = parser.parse(text);

  switch (edit.do) {
    case 'field': {
      const [open, close] = edit.brackets ? ['(', ')'] : edit.wildcards ? ['*', '*'] : selected ? toValueMarks(text, selected) : ['', ''];
      const range = selected ?? at(findEndOfProximity(tree, cursor, edit.name, fields) ?? toEndOfWord(tree, cursor));
      // A word with a wildcard has nothing to pick
      return { ...writeAround(text, range, `${edit.name}:${open}`, close), suggest: !edit.wildcards && !edit.picksElsewhere };
    }
    case 'term': {
      const end = selected ? cursor : findEndOfProximity(tree, cursor, edit.field, fields) ?? toEndOfWord(tree, cursor);
      return { ...writeTerm(text, end, edit.text), suggest: false };
    }
    case 'wrap': {
      const asOne = edit.asOne && selected && !isOneClause(text, selected);
      const before = `${edit.before}${asOne ? '(' : ''}`;
      const after = `${asOne ? ')' : ''}${edit.after ?? ''}`;
      const range = selected ?? at(toEndOfWord(tree, cursor));
      return { ...writeAround(text, range, before, after, selected ? edit.selects : undefined), suggest: false };
    }
    case 'append': {
      if (edit.glued) {
        return { changes: [{ from: cursor, insert: edit.text }], selection: { anchor: cursor + edit.text.length }, suggest: false };
      }
      const end = selected ? cursor : toEndOfWord(tree, cursor);
      // An operator like this follows a term. Without one the cursor stays before it, for the term
      return endsWithTerm(text.slice(0, end))
        ? { ...writeAfter(text, end, `${edit.text} `), suggest: true }
        : { changes: [{ from: end, insert: ` ${edit.text} ` }], selection: { anchor: end }, suggest: false };
    }
    case 'join': {
      const operator = `${edit.operator} `;
      const terms = selected ? getTerms(text, selected) : [];
      if (!selected || terms.length < 2) {
        return { ...writeAfter(text, selected ? cursor : toEndOfWord(tree, cursor), operator), suggest: false };
      }
      const changes = terms.slice(1).map((term) => ({ from: selected.from + term.from, insert: operator }));
      return { changes, selection: { anchor: selected.to + changes.length * operator.length }, suggest: false };
    }
  }
}

const at = (position: number): Range => ({ from: position, to: position });

// What can be written right after the colon of a field: quotes, brackets, a wildcard
function isValue(edit: QueryEdit): boolean {
  return (edit.do === 'wrap' && Boolean(edit.asValue)) || (edit.do === 'append' && Boolean(edit.glued));
}

// A field right before the cursor that has no value yet: `place:`
function findWaitingField(text: string, cursor: number): Range | null {
  const name = /(?:^|[\s(])([\p{L}_]+:)$/u.exec(text.slice(0, cursor))?.[1];
  return name ? { from: cursor - name.length, to: cursor } : null;
}

// The text without the field `name:` that waits for its value at the cursor; as it is without one
function removeWaitingField(name: string, text: string, cursor: number): QueryChange {
  const waiting = findWaitingField(text, cursor);
  const isNamed = waiting !== null && text.slice(waiting.from, waiting.to) === `${name}:`;
  return isNamed
    ? { changes: [{ ...waiting, insert: '' }], selection: { anchor: waiting.from }, suggest: false }
    : { changes: [], selection: { anchor: cursor }, suggest: false };
}

// An item that is chosen while a field waits for its value takes the place of that field: another
// field instead of it, or an operator after all
function replaceWaitingField(
  edit: Exclude<QueryEdit, { do: 'unfield' }>, text: string, waiting: Range, fields?: readonly QueryField[],
): QueryChange {
  const without = `${text.slice(0, waiting.from)}${text.slice(waiting.to)}`;
  const { changes, ...rest } = toChange(edit, without, null, waiting.from, fields);
  const removed = waiting.to - waiting.from;
  return {
    changes: [
      { ...waiting, insert: '' },
      // In the text with the field, what is after the field is that much further on
      ...changes.map((change) => (change.from > waiting.from ? { ...change, from: change.from + removed } : change)),
    ],
    ...rest,
  };
}

// The selection without the spaces around it; null for a cursor, and for a selection of spaces
function trim(text: string, { from, to }: Range): Range | null {
  const selected = text.slice(from, to);
  const start = from + selected.length - selected.trimStart().length;
  return selected.trim() === '' ? null : { from: start, to: start + selected.trim().length };
}

// `before` and `after` around a range, with a space where they would run into the text next to
// them. The cursor goes between the two, after what they are around
function writeAround(text: string, { from, to }: Range, before: string, after: string, selects?: string) {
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
function writeAfter(text: string, position: number, written: string) {
  const lead = needsSpaceBefore(text, position) ? ' ' : '';
  return {
    changes: [{ from: position, insert: `${lead}${written}` }],
    selection: { anchor: position + lead.length + written.length },
  };
}

// A whole term at a place, with a space where it would run into the text next to it, and the cursor after it
function writeTerm(text: string, position: number, term: string) {
  const lead = needsSpaceBefore(text, position) ? ' ' : '';
  const trail = /\s/.test(text.charAt(position)) ? '' : ' ';
  return {
    changes: [{ from: position, insert: `${lead}${term}${trail}` }],
    selection: { anchor: position + lead.length + term.length + 1 },
  };
}

// No space at the start of the text, after a space or an opening bracket, or after the `:` of a
// field: only a value is written there
function needsSpaceBefore(text: string, position: number): boolean {
  return position > 0 && !/[\s(:]/.test(text.charAt(position - 1));
}

function needsSpaceAfter(text: string, position: number): boolean {
  return position < text.length && !/[\s)]/.test(text.charAt(position));
}

// The terms of a selection that follow each other: each is a word, a phrase, a pill, a group, or
// terms with an operator between them. Their places are those in the selection
function getTerms(text: string, { from, to }: Range): SyntaxNode[] {
  return parser.parse(text.slice(from, to)).topNode.getChildren('Expression');
}

// Whether a selection is one word, phrase, pill or group. Anything else needs brackets to be read as one
function isOneClause(text: string, selection: Range): boolean {
  const terms = getTerms(text, selection);
  return terms.length === 1 && terms[0].firstChild?.name === 'Clause';
}

// What goes around a selection to make all of it the value of a field: nothing around one term,
// quotes around words (`person:"jan pietersz"`), brackets around anything else
function toValueMarks(text: string, selection: Range): [string, string] {
  if (isOneClause(text, selection)) {
    return ['', ''];
  }
  const selected = text.slice(selection.from, selection.to);
  const isWords = getTerms(text, selection).every((term) =>
    term.firstChild?.name === 'Clause' && /^[\p{L}\p{N}'.-]+$/u.test(selected.slice(term.from, term.to)));
  return isWords ? ['"', '"'] : ['(', ')'];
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

// The end of the outermost `( … )~N` with a position between its brackets, for a field that says
// something about the whole document: that can't be inside `( … )~N`
function findEndOfProximity(tree: Tree, position: number, field?: string, fields?: readonly QueryField[]): number | undefined {
  const kind = field && new FieldList(fields).kindOf(field);
  if (!kind || isPositional(kind)) {
    return undefined;
  }
  let end: number | undefined;
  for (let node: SyntaxNode | null = tree.resolveInner(position, -1); node; node = node.parent) {
    if (node.name === 'Group' && node.getChild('Proximity') && isBetweenBrackets(node, position)) {
      end = node.to;
    }
  }
  return end;
}
