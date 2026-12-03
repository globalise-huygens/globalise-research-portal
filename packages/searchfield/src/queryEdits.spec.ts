import { describe, expect, it } from 'vitest';
import { toQueryChange, type QueryEdit } from './queryEdits';
import type { QueryField } from './lucene/ast/types';

const fields: QueryField[] = [
  { name: 'place', kind: 'object' },
  { name: 'event', kind: 'category' },
  { name: 'year', kind: 'year' },
  { name: 'title', kind: 'metadata' },
  { name: 'translation', kind: 'translation' },
];

const place: QueryEdit = { do: 'field', name: 'place' };
const year: QueryEdit = { do: 'field', name: 'year' };
const phrase: QueryEdit = { do: 'wrap', before: '"', after: '"' };
const group: QueryEdit = { do: 'wrap', before: '(', after: ')' };
const near: QueryEdit = { do: 'wrap', before: '(', after: ')~5', selects: '5' };
const not: QueryEdit = { do: 'wrap', before: 'NOT ', asOne: true };
const notIn: QueryEdit = { do: 'append', text: 'NOT IN' };
const or: QueryEdit = { do: 'join', operator: 'OR' };

// The text after an edit. In the text before and after, `|` is the cursor and `[ … ]` the selection
function edit(edit: QueryEdit, marked: string): string {
  const cursor = marked.indexOf('|');
  const from = cursor >= 0 ? cursor : marked.indexOf('[');
  const to = cursor >= 0 ? cursor : marked.indexOf(']') - 1;
  const text = marked.replace(/[|[\]]/g, '');

  const { changes, selection } = toQueryChange(edit, text, { from, to }, fields);
  const changed = [...changes].reverse()
    .reduce((result, change) => `${result.slice(0, change.from)}${change.insert}${result.slice(change.from)}`, text);
  const { anchor, head } = selection;
  return head === undefined
    ? `${changed.slice(0, anchor)}|${changed.slice(anchor)}`
    : `${changed.slice(0, anchor)}[${changed.slice(anchor, head)}]${changed.slice(head)}`;
}

describe(toQueryChange.name, () => {
  it('writes a field at the cursor, with the cursor where its value goes', () => {
    expect(edit(place, '|')).toBe('place:|');
    expect(edit(place, 'peper|')).toBe('peper place:|');
    expect(edit(place, 'peper |')).toBe('peper place:|');
    expect(edit(place, '|peper')).toBe('place:| peper');
    expect(edit(place, 'peper | zadel')).toBe('peper place:| zadel');
    expect(edit(place, '(|)~5')).toBe('(place:|)~5');
  });

  it('writes after the word, the phrase or the pill that the cursor is in', () => {
    expect(edit(place, 'pe|per zadel')).toBe('peper place:| zadel');
    expect(edit(place, '"wilde| paarden" zadel')).toBe('"wilde paarden" place:| zadel');
    expect(edit(place, 'tit|le:missive')).toBe('title:missive place:|');
    expect(edit(place, 'title:mis|sive')).toBe('title:missive place:|');
    expect(edit(group, 'timmer|man~1')).toBe('timmerman~1 (|)');
  });

  it('writes where the cursor is between brackets', () => {
    expect(edit(place, '(peper | zadel)~5')).toBe('(peper place:| zadel)~5');
    expect(edit(place, '(peper zadel|)')).toBe('(peper zadel place:|)');
    expect(edit(place, 'title:(missive |)')).toBe('title:(missive place:|)');
    expect(edit(place, '(peper (ze|il OR mast))')).toBe('(peper (zeil place:| OR mast))');
  });

  it('makes the selection the value of a field', () => {
    expect(edit(place, '[batavia]')).toBe('place:batavia|');
    expect(edit(place, 'peper [batavia] zadel')).toBe('peper place:batavia| zadel');
    expect(edit(place, 'peper[ batavia ]zadel')).toBe('peper place:batavia| zadel');
  });

  it('writes a field that is about the whole document after the ( … )~N that the cursor is in', () => {
    expect(edit(year, '(place:Batavia event:Payment |)~5')).toBe('(place:Batavia event:Payment )~5 year:|');
    expect(edit(year, '((peper zadel|)~5 mast)~9 zeil')).toBe('((peper zadel)~5 mast)~9 year:| zeil');
    expect(edit({ do: 'field', name: 'translation', brackets: true }, '(peper |)~5')).toBe('(peper )~5 translation:(|)');
    // In other brackets, and for a field of the text, the cursor decides
    expect(edit(year, '(peper |)')).toBe('(peper year:|)');
    expect(edit(place, '(peper |)~5')).toBe('(peper place:|)~5');
    expect(edit(year, '(peper zadel)~5|')).toBe('(peper zadel)~5 year:|');
  });

  it('writes a field with brackets for its value', () => {
    expect(edit({ do: 'field', name: 'translation', brackets: true }, 'peper |')).toBe('peper translation:(|)');
    expect(edit({ do: 'field', name: 'translation', brackets: true }, '[pepper cloves]')).toBe('translation:(pepper cloves|)');
  });

  it('wraps the selection, or writes both sides at the cursor', () => {
    expect(edit(phrase, '|')).toBe('"|"');
    expect(edit(phrase, 'peper |')).toBe('peper "|"');
    expect(edit(phrase, '[wilde paarden] zadel')).toBe('"wilde paarden|" zadel');
    expect(edit(group, 'zadel [paard OR ezel]')).toBe('zadel (paard OR ezel|)');
    expect(edit(group, 'place:|')).toBe('place:(|)');
  });

  it('puts the selection within N words, with the number selected', () => {
    expect(edit(near, '[place:Batavia event:Payment] year:1680')).toBe('(place:Batavia event:Payment)~[5] year:1680');
    expect(edit(near, 'peper |')).toBe('peper (|)~5');
    expect(edit(near, '|zadel')).toBe('(|)~5 zadel');
  });

  it('writes NOT before the selection, with brackets around more than one term', () => {
    expect(edit(not, 'peper |')).toBe('peper NOT |');
    expect(edit(not, 'peper [zadel]')).toBe('peper NOT zadel|');
    expect(edit(not, 'peper ["wilde paarden"]')).toBe('peper NOT "wilde paarden"|');
    expect(edit(not, 'peper [(zadel mast)~5]')).toBe('peper NOT (zadel mast)~5|');
    expect(edit(not, 'peper [zadel mast]')).toBe('peper NOT (zadel mast|)');
    expect(edit(not, 'peper [zadel OR mast]')).toBe('peper NOT (zadel OR mast|)');
  });

  it('writes an operator between the terms of the selection', () => {
    expect(edit(or, '[peper nagelen]')).toBe('peper OR nagelen|');
    expect(edit(or, 'zadel [paard ezel "wilde paarden"] mast')).toBe('zadel paard OR ezel OR "wilde paarden"| mast');
    expect(edit(or, '[place:Batavia (peper zadel)~5]')).toBe('place:Batavia OR (peper zadel)~5|');
    // Terms with an operator between them stay together
    expect(edit(or, '[peper AND zadel mast]')).toBe('peper AND zadel OR mast|');
  });

  it('writes an operator after a single term or at the cursor, for the term that follows', () => {
    expect(edit(or, '[peper] zadel')).toBe('peper OR | zadel');
    expect(edit(or, 'peper|')).toBe('peper OR |');
    expect(edit(or, '|')).toBe('OR |');
    expect(edit(or, 'pe|per zadel')).toBe('peper OR | zadel');
  });

  it('writes NOT IN after the selection or at the cursor', () => {
    expect(edit(notIn, '[batavia] zadel')).toBe('batavia NOT IN | zadel');
    expect(edit(notIn, 'batavia|')).toBe('batavia NOT IN |');
    expect(edit(notIn, 'bata|via')).toBe('batavia NOT IN |');
  });

  it('writes a wildcard or a distance right where the cursor is', () => {
    expect(edit({ do: 'append', text: '*', glued: true }, 'slav|')).toBe('slav*|');
    expect(edit({ do: 'append', text: '*', glued: true }, 'sl|ven')).toBe('sl*|ven');
    expect(edit({ do: 'append', text: '~1', glued: true }, '[timmerman] zadel')).toBe('timmerman~1| zadel');
    expect(edit({ do: 'append', text: '~1', glued: true }, '[timmerman ]zadel')).toBe('timmerman~1| zadel');
  });

  it('takes a selection of spaces as a cursor', () => {
    expect(edit(group, 'peper[  ]zadel')).toBe('peper  (|) zadel');
  });
});
