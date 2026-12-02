import { FieldList } from './lucene/ast/fields';
import type { QueryField } from './lucene/ast/types';

/**
 * What is being typed where the cursor is, for the suggestions: words without a field, or the
 * value after `field:`. `from` and `to` are where it is in the text; for a value, `from` is where
 * the name of the field starts.
 */
export type Typing =
  | { kind: 'words'; text: string; from: number; to: number }
  | { kind: 'value'; field: string; text: string; from: number; to: number };

// A name can have this many words: more are not looked up together
const maxWords = 5;

const operator = /(?:^|\s)(?:AND|OR|NOT|IN)(?=\s)/g;
const fieldPrefix = /(^|[\s(])([\p{L}_]+):/gu;
const words = /^[\p{L}\p{N}'.\- ]+$/u;

/**
 * Reads what is being typed from the text before the cursor. A name can have spaces, so the words
 * since the last operator, bracket, quote or pill belong together, as does all that follows a
 * field. Null when there is nothing to suggest for: after a closed quote, in a word with a
 * wildcard, a `~` or a `^`, or after two spaces.
 */
export function getTyping(before: string, fields?: readonly QueryField[]): Typing | null {
  return getValueTyping(before, new FieldList(fields)) ?? getWordsTyping(before, 0);
}

function getValueTyping(before: string, fields: FieldList): Typing | null {
  const prefixes = [...before.matchAll(fieldPrefix)];
  const last = prefixes[prefixes.length - 1] as RegExpMatchArray | undefined;
  const field = last && fields.find(last[2]);
  if (!last || !field) {
    return null;
  }
  const from = last.index! + last[1].length;
  const rest = before.slice(last.index! + last[0].length);
  const typing = (text: string): Typing => ({ kind: 'value', field: field.name, text, from, to: before.length });

  if (rest.startsWith('"')) {
    // A quote that is closed ends the value
    return rest.slice(1).includes('"') ? null : typing(rest.slice(1));
  }
  return isRunOfWords(rest) || rest === '' ? typing(rest) : null;
}

// The words that follow the first word of a value, when the value as a whole has no suggestions:
// in `person:jan pietersz`, the word `pietersz` is a word of its own
export function getWordsAfterValue(typing: Typing): Typing | null {
  if (typing.kind !== 'value' || !/\S\s+\S/.test(typing.text)) {
    return null;
  }
  const afterFirstWord = typing.text.search(/\s/);
  return getWordsTyping(typing.text.slice(afterFirstWord), typing.to - typing.text.length + afterFirstWord);
}

function getWordsTyping(before: string, offset: number): Typing | null {
  const breaks = [
    before.lastIndexOf('('), before.lastIndexOf(')'), before.lastIndexOf('"'), before.lastIndexOf('}'),
    ...[...before.matchAll(operator)].map((match) => match.index + match[0].length - 1),
  ];
  const run = before.slice(Math.max(...breaks) + 1);
  if (!isRunOfWords(run)) {
    return null;
  }
  const typed = run.trimStart().split(' ').slice(-maxWords).join(' ');
  return { kind: 'words', text: typed, from: offset + before.length - typed.length, to: offset + before.length };
}

// Words with single spaces between them, the last one still being typed. Two spaces end a name
function isRunOfWords(text: string): boolean {
  return words.test(text.trimStart()) && !/\s\s/.test(text.trimStart()) && text.trim() !== '' && !/\s(AND|OR|NOT|IN)\s/.test(` ${text}`);
}
