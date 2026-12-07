import { EditorState } from '@codemirror/state';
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
const phrase: QueryEdit = { do: 'wrap', before: '"', after: '"', asValue: true };
const group: QueryEdit = { do: 'wrap', before: '(', after: ')', asValue: true };
const near: QueryEdit = { do: 'wrap', before: '(', after: ')~5', selects: '5' };
const not: QueryEdit = { do: 'wrap', before: 'NOT ', asOne: true };
const notIn: QueryEdit = { do: 'append', text: 'NOT IN' };
const or: QueryEdit = { do: 'join', operator: 'OR' };

// The text after an edit, as the editor makes it. In the text before and after, `|` is the cursor
// and `[ … ]` the selection
function edit(edit: QueryEdit, marked: string): string {
  const cursor = marked.indexOf('|');
  const from = cursor >= 0 ? cursor : marked.indexOf('[');
  const to = cursor >= 0 ? cursor : marked.indexOf(']') - 1;
  const text = marked.replace(/[|[\]]/g, '');

  const { changes, selection } = toQueryChange(edit, text, { from, to }, fields);
  const { doc, selection: { main } } = EditorState.create({ doc: text }).update({ changes, selection }).state;
  const changed = doc.toString();
  return main.empty
    ? `${changed.slice(0, main.head)}|${changed.slice(main.head)}`
    : `${changed.slice(0, main.from)}[${changed.slice(main.from, main.to)}]${changed.slice(main.to)}`;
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
    expect(edit(place, '["de kaap"] zadel')).toBe('place:"de kaap"| zadel');
  });

  it('puts quotes around words that become a value, and brackets around anything else', () => {
    expect(edit({ do: 'field', name: 'title' }, 'peper [generale missive]')).toBe('peper title:"generale missive|"');
    expect(edit(place, '[de kaap] zadel')).toBe('place:"de kaap|" zadel');
    expect(edit(place, '[ternate OR ambon] zadel')).toBe('place:(ternate OR ambon|) zadel');
    expect(edit(place, '[batav* ambon]')).toBe('place:(batav* ambon|)');
  });

  it('writes a value after a field that waits for it, and any other item in place of that field', () => {
    expect(edit(phrase, 'peper place:|')).toBe('peper place:"|"');
    expect(edit(group, 'place:|')).toBe('place:(|)');
    expect(edit({ do: 'append', text: '*', glued: true }, 'place:|')).toBe('place:*|');
    // Another field instead, or an operator after all
    expect(edit({ do: 'field', name: 'event' }, 'peper place:|')).toBe('peper event:|');
    expect(edit(year, '(peper place:|)~5 zadel')).toBe('(peper )~5 year:| zadel');
    expect(edit(or, 'peper place:| zadel')).toBe('peper OR | zadel');
    expect(edit(not, 'place:|')).toBe('NOT |');
    expect(edit(near, 'peper place:|')).toBe('peper (|)~5');
    // A field with a value is left as it is
    expect(edit(place, 'peper title:missive|')).toBe('peper title:missive place:|');
  });

  it('takes a field away again that still waits for its value', () => {
    const unplace: QueryEdit = { do: 'unfield', name: 'place' };
    expect(edit(unplace, 'place:|')).toBe('|');
    expect(edit(unplace, 'peper place:| zadel')).toBe('peper | zadel');
    // Another field, a field with a value, and a cursor elsewhere are left as they are
    expect(edit(unplace, 'peper event:|')).toBe('peper event:|');
    expect(edit(unplace, 'peper place:batavia|')).toBe('peper place:batavia|');
    expect(edit(unplace, 'place: peper|')).toBe('place: peper|');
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

  it('writes a field with wildcards for a word anywhere in its value, and nothing to pick', () => {
    const anywhere: QueryEdit = { do: 'field', name: 'place', wildcards: true };

    expect(edit(anywhere, 'peper |')).toBe('peper place:*|*');
    expect(edit(anywhere, 'peper place:| zadel')).toBe('peper place:*|* zadel');
    expect(toQueryChange(anywhere, 'peper ', { from: 6, to: 6 }, fields).suggest).toBe(false);
  });

  it('opens no suggestions for a field whose value is picked where the edit comes from', () => {
    const event: QueryEdit = { do: 'field', name: 'event', picksElsewhere: true };

    expect(edit(event, 'peper |')).toBe('peper event:|');
    expect(toQueryChange(event, 'peper ', { from: 6, to: 6 }, fields).suggest).toBe(false);
  });

  it('writes a whole term after the word at the cursor or after the selection, with the cursor after it', () => {
    const anyPlace: QueryEdit = { do: 'term', text: 'place:*', field: 'place' };

    expect(edit(anyPlace, '|')).toBe('place:* |');
    expect(edit(anyPlace, 'pe|per zadel')).toBe('peper place:* |zadel');
    expect(edit(anyPlace, '(peper |)~5')).toBe('(peper place:* |)~5');
    expect(edit(anyPlace, '[peper] zadel')).toBe('peper place:* |zadel');
    expect(toQueryChange(anyPlace, '', { from: 0, to: 0 }, fields).suggest).toBe(false);
  });

  it('writes a term in place of a field that waits for its value, and one about the whole document after ( … )~N', () => {
    expect(edit({ do: 'term', text: 'event:Payment', field: 'event' }, 'peper event:|')).toBe('peper event:Payment |');
    expect(edit({ do: 'term', text: 'place:*', field: 'place' }, '(peper person:|)~5')).toBe('(peper place:* |)~5');
    expect(edit({ do: 'term', text: 'title:*', field: 'title' }, '(peper zadel|)~5 mast')).toBe('(peper zadel)~5 title:* |mast');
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

  it('writes NOT IN after the selection or after the term at the cursor', () => {
    expect(edit(notIn, '[batavia] zadel')).toBe('batavia NOT IN | zadel');
    expect(edit(notIn, 'batavia|')).toBe('batavia NOT IN |');
    expect(edit(notIn, 'bata|via')).toBe('batavia NOT IN |');
  });

  it('leaves the cursor before NOT IN where no term is before it', () => {
    expect(edit(notIn, '|')).toBe('| NOT IN ');
    expect(edit(notIn, 'peper OR |')).toBe('peper OR | NOT IN ');
    expect(edit(notIn, 'place:|')).toBe('| NOT IN ');
  });

  it('says whether what is at the cursor is to be picked: the value of a field, the field after NOT IN', () => {
    const suggests = (item: QueryEdit, text: string) => toQueryChange(item, text, { from: text.length, to: text.length }, fields).suggest;

    expect(suggests(place, 'peper')).toBe(true);
    expect(suggests(notIn, 'batavia')).toBe(true);
    expect(suggests(notIn, '')).toBe(false);
    expect(suggests(or, 'peper')).toBe(false);
    expect(suggests(group, 'peper')).toBe(false);
    expect(toQueryChange(or, 'peper nagelen', { from: 0, to: 13 }, fields).suggest).toBe(false);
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
