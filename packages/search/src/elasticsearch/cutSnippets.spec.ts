import { describe, expect, it } from 'vitest';
import type { Offsets } from '@knaw-huc/faceted-search-react';
import { cutSnippets } from './cutSnippets';

// The places of every `word` in a text
function find(text: string, word: string): Offsets[] {
  return [...text.matchAll(new RegExp(word, 'g'))].map(({ index }) => ({ start: index, end: index + word.length }));
}

// A text of words of five letters, with the words of `words` at their places among them
function toText(length: number, words: Record<number, string>): string {
  return Array.from({ length }, (_, at) => words[at] ?? 'abcde').join(' ');
}

const cut = (text: string, word: string, size = 60) => cutSnippets(text, find(text, word), size).map(({ snippet }) => snippet);
// What is marked in a snippet
const marked = ({ text, hits }: { text: string; hits: Offsets[] }) => hits.map(({ start, end }) => text.slice(start, end));

describe(cutSnippets.name, () => {
  it('puts a hit in the middle of its snippet, with as much text before it as after it', () => {
    const [snippet] = cut(toText(60, { 30: 'peper' }), 'peper');
    const [hit] = snippet.hits;

    expect(marked(snippet)).toEqual(['peper']);
    expect(snippet.text.length).toBeGreaterThan(48);
    expect(snippet.text.length).toBeLessThanOrEqual(60);
    expect(Math.abs(hit.start - (snippet.text.length - hit.end))).toBeLessThanOrEqual(6);
  });

  it('starts and ends a snippet at a word, without space around it', () => {
    const [snippet] = cut(toText(60, { 30: 'peper' }), 'peper', 57);

    expect(snippet.text).toMatch(/^abcde .* abcde$/);
    expect(snippet.text.split(' ').every((word) => word === 'abcde' || word === 'peper')).toBe(true);
  });

  it('is a part of the text as it is, so that the viewer finds it there', () => {
    const text = `een brief\nvan  ${toText(10, {})} peper\n ${toText(10, {})}`;
    const [snippet] = cut(text, 'peper');

    expect(text).toContain(snippet.text);
  });

  it('gives a hit at the start of the text the room after it, and one at the end the room before it', () => {
    const text = toText(60, { 0: 'peper', 59: 'peper' });
    const [first, last] = cut(text, 'peper');

    expect(first.text.startsWith('peper abcde')).toBe(true);
    expect(first.text.length).toBeGreaterThan(48);
    expect(last.text.endsWith('abcde peper')).toBe(true);
    expect(last.text.length).toBeGreaterThan(48);
  });

  it('shows hits that are close together in one snippet, in the middle of it as a group', () => {
    const [snippet, ...others] = cut(toText(60, { 30: 'peper', 32: 'peper' }), 'peper');

    expect(others).toEqual([]);
    expect(marked(snippet)).toEqual(['peper', 'peper']);
    const before = snippet.hits[0].start;
    const after = snippet.text.length - snippet.hits[1].end;
    expect(Math.abs(before - after)).toBeLessThanOrEqual(6);
  });

  it('gives a hit that is further on a snippet of its own', () => {
    // Half a snippet is 30 characters: the second hit ends 41 after the start of the first
    const snippets = cut(toText(60, { 20: 'peper', 26: 'peper' }), 'peper');

    expect(snippets.map(marked)).toEqual([['peper'], ['peper']]);
  });

  it('has no text in two snippets: two snippets next to each other meet halfway between their hits', () => {
    const text = toText(60, { 20: 'peper', 26: 'peper' });
    const [first, second] = cutSnippets(text, find(text, 'peper'), 60);
    const endOfFirst = first.firstHit.start - first.snippet.hits[0].start + first.snippet.text.length;
    const startOfSecond = second.firstHit.start - second.snippet.hits[0].start;

    expect(endOfFirst).toBeLessThanOrEqual(startOfSecond);
    // What a snippet can't have on the side of the other, it has on its other side
    expect(first.snippet.text.length).toBeGreaterThan(48);
    expect(second.snippet.text.length).toBeGreaterThan(48);
  });

  it('gives the place in the text of the first hit of each snippet', () => {
    const text = toText(60, { 20: 'peper', 22: 'peper', 50: 'peper' });
    const [first, second, third] = find(text, 'peper');

    expect(cutSnippets(text, [first, second, third], 60).map(({ firstHit }) => firstHit)).toEqual([first, third]);
  });

  it('keeps a hit whole that is longer than a snippet, and one in a text without spaces', () => {
    const long = 'x'.repeat(100);
    expect(cut(`abcde ${long} abcde`, long).map(({ text }) => text)).toEqual([long]);

    const text = `${'a'.repeat(100)}peper${'b'.repeat(100)}`;
    expect(cut(text, 'peper').map(marked)).toEqual([['peper']]);
  });

  it('does not run on into a part of the text that is left out, and has more text on its other side', () => {
    // The index has the last 60 characters of this text twice; the hit is 3 words before the end of the first
    const document = toText(60, { 56: 'peper' });
    const text = `${document}${document.slice(-60)}`;
    const copy = { start: document.length, end: text.length };
    const [hit] = find(text, 'peper');

    const [{ snippet }] = cutSnippets(text, [hit], 60, [copy]);

    expect(snippet.text.endsWith('peper abcde abcde abcde')).toBe(true);
    expect(snippet.text.length).toBeGreaterThan(48);
    // Without it the snippet has the start of the copy after the end of the document
    expect(cutSnippets(text, [hit], 60)[0].snippet.text.endsWith('peper abcde abcde abcde')).toBe(false);
  });

  it('keeps the last word of the document when the copy follows it without a space, and the first word after a copy', () => {
    const document = `${toText(20, { 16: 'peper' })} einde.`;
    const text = `${document}${document.slice(-40)}laatste woorden peper hier`;
    const copy = { start: document.length, end: document.length + 40 };
    const [first, , last] = find(text, 'peper');

    const [before, after] = cutSnippets(text, [first, last], 60, [copy]).map(({ snippet }) => snippet.text);

    expect(before.endsWith('peper abcde abcde abcde einde.')).toBe(true);
    expect(after).toBe('laatste woorden peper hier');
  });

  it('does not start in a part that is left out before its hit', () => {
    const text = toText(60, { 30: 'peper' });
    const [hit] = find(text, 'peper');

    const [{ snippet }] = cutSnippets(text, [hit], 60, [{ start: 0, end: hit.start - 12 }]);

    expect(snippet.text.startsWith('abcde abcde peper')).toBe(true);
  });

  it('has no snippets for a text without hits', () => {
    expect(cutSnippets('abcde abcde', [], 60)).toEqual([]);
  });
});
