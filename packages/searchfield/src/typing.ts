import { FieldList } from './lucene/ast/fields';
import type { QueryField } from './lucene/ast/types';

/**
 * What is being typed where the cursor is, for the suggestions: words without a field, the value
 * after `field:`, or the field after `NOT IN`. `from` and `to` are the part of the text that a
 * picked suggestion replaces; for a value that starts at the name of the field, and for a value in
 * quotes it ends after the closing quote when there is one.
 */
export type Typing =
  | { kind: 'words'; text: string; from: number; to: number }
  | { kind: 'value'; field: string; text: string; from: number; to: number; quoted: boolean }
  | { kind: 'container'; text: string; from: number; to: number };

// A name can have this many words: more are not looked up together
const maxWords = 5;

const fieldPrefix = /(^|[\s(])([\p{L}_]+):/gu;
// The start of a field name after `NOT IN`, at the end of the text
const afterNotIn = /\sNOT\s+IN\s+([\p{L}_]*)$/u;
const word = /^[\p{L}\p{N}'.-]+$/u;
const operators = ['AND', 'OR', 'NOT', 'IN'];
// What ends a run of words, besides a token that is no word: brackets, quotes, the end of a pill, a comma
const breaks = ['(', ')', '"', '}', ','];

/**
 * Reads what is being typed from the text before the cursor, and checks the text after it. A name
 * can have spaces, so the words since the last thing that is no word belong together, as does all
 * that follows a field. Null when there is nothing to suggest for: in a phrase, in the middle of a
 * word or of a quoted value, in a word with a wildcard, a `~` or a `^`, after two spaces, or in
 * a search in the translation.
 */
export function getTyping(before: string, fields?: readonly QueryField[], after = ''): Typing | null {
  const known = new FieldList(fields);
  if (word.test(after.charAt(0)) || isInTranslation(before, known)) {
    return null;
  }
  return getContainerTyping(before)
    ?? getValueTyping(before, after, known)
    ?? (isInPhrase(before) ? null : getWordsTyping(before, 0));
}

// In a search in the translation, `translation:( … )` or `translation:word`: that text has no
// annotations, so nothing in it is a record, a concept or a field to suggest
function isInTranslation(before: string, fields: FieldList): boolean {
  return [...before.matchAll(fieldPrefix)].some((prefix) => {
    const value = before.slice(prefix.index + prefix[0].length);
    return fields.find(prefix[2])?.kind === 'translation' && (value.startsWith('(') ? isOpen(value) : !/\s/.test(value));
  });
}

// Whether the bracket that a text starts with is not closed in it
function isOpen(text: string): boolean {
  let depth = 0;
  for (const sign of text) {
    depth += sign === '(' ? 1 : sign === ')' ? -1 : 0;
    if (depth === 0) {
      return false;
    }
  }
  return true;
}

// `NOT IN` is that operator after a term, as the parser reads it; elsewhere it is NOT and the word IN
function getContainerTyping(before: string): Typing | null {
  const match = isInPhrase(before) ? null : afterNotIn.exec(before);
  if (!match || !endsWithTerm(before.slice(0, match.index))) {
    return null;
  }
  const name = match[1];
  return { kind: 'container', text: name, from: before.length - name.length, to: before.length };
}

/**
 * Whether a text ends with a term: a word, a phrase, a pill or a closing bracket. Not after an
 * operator, an opening bracket, a comma or the name of a field, and not at the start
 */
export function endsWithTerm(text: string): boolean {
  const last = text.trimEnd().split(/\s+/).pop() ?? '';
  return last !== '' && !/[(:,]$/.test(last) && !operators.includes(last);
}

function getValueTyping(before: string, after: string, fields: FieldList): Typing | null {
  const prefixes = [...before.matchAll(fieldPrefix)];
  const last = prefixes[prefixes.length - 1] as RegExpMatchArray | undefined;
  const field = last && fields.find(last[2]);
  if (!last || !field) {
    return null;
  }
  const from = last.index! + last[1].length;
  const rest = before.slice(last.index! + last[0].length);
  const typing = (text: string, to: number, quoted: boolean): Typing => ({ kind: 'value', field: field.name, text, from, to, quoted });

  if (rest.startsWith('"')) {
    // A quote that is closed ends the value; a cursor in the middle of the value has no suggestions
    const closing = after.indexOf('"');
    if (rest.slice(1).includes('"') || closing > 0) {
      return null;
    }
    return typing(rest.slice(1), before.length + (closing === 0 ? 1 : 0), true);
  }
  return rest === '' || getWordsTyping(rest, 0)?.text === rest.trimStart() ? typing(rest, before.length, false) : null;
}

// The words that follow the first word of a value, when the value as a whole has no suggestions:
// in `person:jan pietersz`, the word `pietersz` is a word of its own
export function getWordsAfterValue(typing: Typing): Typing | null {
  if (typing.kind !== 'value' || typing.quoted || !/\S\s+\S/.test(typing.text)) {
    return null;
  }
  const afterFirstWord = typing.text.search(/\s/);
  return getWordsTyping(typing.text.slice(afterFirstWord), typing.to - typing.text.length + afterFirstWord);
}

// The words at the end of the text, since the last thing that is no word: an operator, a bracket,
// a field with its value, a word with a wildcard. The last word can still be empty, after a space
function getWordsTyping(before: string, offset: number): Typing | null {
  const run = before.slice(Math.max(...breaks.map((character) => before.lastIndexOf(character))) + 1);
  // Two spaces end a name
  if (/\s\s$/.test(run)) {
    return null;
  }
  const tokens = run.split(' ');
  const isWord = (token: string) => word.test(token) && !operators.includes(token);
  // After a space the last word is still empty
  const endsWithSpace = tokens[tokens.length - 1] === '';
  const end = endsWithSpace ? tokens.length - 1 : tokens.length;
  let start = end;
  while (start > 0 && isWord(tokens[start - 1])) {
    start -= 1;
  }
  const words = tokens.slice(start, end).slice(-maxWords);
  if (words.length === 0) {
    return null;
  }
  const typed = `${words.join(' ')}${endsWithSpace ? ' ' : ''}`;
  return { kind: 'words', text: typed, from: offset + before.length - typed.length, to: offset + before.length };
}

// Inside a phrase that is not closed yet: an odd number of quotes before the cursor
function isInPhrase(before: string): boolean {
  return (before.replace(/\\./g, '').match(/"/g) ?? []).length % 2 === 1;
}
