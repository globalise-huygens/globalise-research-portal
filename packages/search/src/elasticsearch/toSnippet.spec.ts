import { describe, expect, it } from 'vitest';
import { toSnippet } from './toSnippet';

describe(toSnippet.name, () => {
  it('gives the text without the marks of the index', () => {
    const snippet = toSnippet('te [Batavia](type%3APlace&placeId%3AGLOB2_894) [betaelt](_hit_term=type%3APayment&type%3APayment).');

    expect(snippet.text).toBe('te Batavia betaelt.');
  });

  it('marks the hits and the annotations, with the annotation types and without their ids', () => {
    const snippet = toSnippet('te [Batavia](type%3APlace&placeId%3AGLOB2_894) [betaelt](_hit_term=type%3APayment&type%3APayment).');

    expect(snippet.marks).toEqual([
      { start: 3, end: 10, isHit: false, types: ['Place'] },
      { start: 11, end: 18, isHit: true, types: ['Payment'] },
    ]);
  });

  it('marks a hit that is a plain word', () => {
    expect(toSnippet('een [paerd](_hit_term=paerd)').marks).toEqual([{ start: 4, end: 9, isHit: true, types: [] }]);
  });

  it('leaves out the hit term, however long it is', () => {
    // As the index writes the hit term of a concept with many concepts below it
    const hitTerm = `annotatedText%3A%28${'personId%3A172d4b4f-95b2-433d-a57a-75fa8806044a+'.repeat(100)}%29`;
    const snippet = toSnippet(`den [Koopman](_hit_term=${hitTerm}&type%3APerson&personId%3A172d4b4f)`);

    expect(JSON.stringify(snippet)).not.toContain('personId');
    expect(snippet.marks).toEqual([{ start: 4, end: 11, isHit: true, types: ['Person'] }]);
  });

  it('reads every type of a part with more than one', () => {
    expect(toSnippet('[Puseliers](type%3APersistentItem&type%3APlace)').marks[0].types).toEqual(['PersistentItem', 'Place']);
  });

  it('reads the types that an earlier run of the index wrote without "type:"', () => {
    const snippet = toSnippet('[Batavia](_hit_term=batavia&Place&GLOB2_894) aan d\' [Heer](Person&9818e686-ec0b-4288-ab89-1d6d4057add0)');

    expect(snippet.marks.map(({ types }) => types)).toEqual([['Place'], ['Person']]);
  });

  it('has no mark for brackets that are text', () => {
    expect(toSnippet('[sic](x) [paerd](_hit_term=paerd)').marks).toEqual([{ start: 4, end: 9, isHit: true, types: [] }]);
  });
});
