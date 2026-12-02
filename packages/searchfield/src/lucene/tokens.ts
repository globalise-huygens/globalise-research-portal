import { ExternalTokenizer } from '@lezer/lr';
import { NotIn } from './parser.terms';
import type { InputStream } from '@lezer/lr';

// Reads `NOT IN` as one token, where the parser expects it: after a term, as in `batavia NOT IN place`.
// Elsewhere `NOT` is the usual operator and `IN` a plain word. A grammar rule can't do this, because
// it would have to choose between `NOT IN` and `NOT` before it reaches the `IN`.
export const notInTokenizer = new ExternalTokenizer((input, stack) => {
  if (!stack.canShift(NotIn) || !matches(input, 0, 'NOT')) {return;}

  let offset = 3;
  if (!isSpace(input.peek(offset))) {return;}
  while (isSpace(input.peek(offset))) {offset++;}

  if (!matches(input, offset, 'IN') || isTermCharacter(input.peek(offset + 2))) {return;}
  input.acceptToken(NotIn, offset + 2);
});

function matches(input: InputStream, offset: number, word: string): boolean {
  return charCodes(word).every((code, i) => input.peek(offset + i) === code);
}

const charCodes = (text: string) => Array.from({ length: text.length }, (_, i) => text.charCodeAt(i));

const spaces = new Set(charCodes(' \t\n\r'));

function isSpace(code: number): boolean {
  return spaces.has(code);
}

// The characters that end a Term in lucene.grammar, and the end of the input (-1)
const termEnds = new Set(charCodes(' \t\n\r()[]{}"/~^:\\@,'));

function isTermCharacter(code: number): boolean {
  return code !== -1 && !termEnds.has(code);
}
