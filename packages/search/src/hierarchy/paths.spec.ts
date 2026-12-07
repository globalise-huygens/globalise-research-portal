import { describe, expect, it } from 'vitest';
import {
  ownLabel, toConceptUri, toLastLevel, toLevels, toOwnId, toOwnLabel, toParentPath, toRecordUri, toRowKey, toTextField, toThesaurusId, toTreeLevel,
} from './paths';

describe('the ways of the indexes', () => {
  it('have their levels from broad to narrow, the last of which is what the way leads to', () => {
    expect(toLevels('place:asia|place:java|place:batavia')).toEqual(['place:asia', 'place:java', 'place:batavia']);
    expect(toLastLevel('place:asia|place:java|place:batavia')).toBe('place:batavia');
    expect(toLastLevel('place:asia')).toBe('place:asia');
  });

  it('have the way to the level above, but for the first level', () => {
    expect(toParentPath('a|b|c')).toBe('a|b');
    expect(toParentPath('a')).toBeUndefined();
  });

  it('name a concept by its id in the thesaurus, with or without what is before it', () => {
    expect(toThesaurusId('thesaurus:abc-1')).toBe('abc-1');
    expect(toThesaurusId('https://id.globalise.nl/hdl:20.500.14722/thesaurus:abc-1')).toBe('abc-1');
    expect(toThesaurusId('abc-1')).toBe('abc-1');
    expect(toConceptUri('top|abc-1')).toMatch(/\/hdl:20\.500\.14722\/thesaurus:abc-1$/);
  });

  it('have the address of the record at their end, when that is a record of ours', () => {
    expect(toRecordUri('place:GLOB2_903|place:GLOB2_894')).toMatch(/\/hdl:20\.500\.14722\/place:GLOB2_894$/);
    expect(toRecordUri('thesaurus:a|thesaurus:b|')).toMatch(/\/hdl:20\.500\.14722\/thesaurus:b$/);
    // A place outside the gazetteer is an address elsewhere, and a name is no record
    expect(toRecordUri('http://sws.geonames.org/2759794/')).toBeUndefined();
    expect(toRecordUri('Laos')).toBeUndefined();
  });

  it('are found as text in the field without `.tree`', () => {
    expect(toTextField('personOccupation.tree')).toBe('personOccupation');
    expect(toTextField('place')).toBe('place');
  });
});

describe('the row of a level itself', () => {
  it('is the way to the level with nothing after it', () => {
    expect(toOwnId('a|b')).toBe('a|b|');
    // Under its level it does not say the name again; by itself, in a chip, it does
    expect(ownLabel).toBe('not further specified');
    expect(toOwnLabel('steward')).toBe('steward, not further specified');
    expect(toTreeLevel('a|b|')).toEqual({ path: 'a|b', itself: true });
    expect(toTreeLevel('a|b')).toEqual({ path: 'a|b', itself: false });
  });
});

describe(toRowKey.name, () => {
  it('is the record of a row, wherever it is in the tree: its rows are ticked together', () => {
    expect(toRowKey('trade|merchant')).toBe('merchant');
    expect(toRowKey('rank|officer|merchant')).toBe('merchant');
  });

  it('tells the record itself from the record with what is below it', () => {
    expect(toRowKey('trade|merchant|')).toBe('merchant|');
    expect(toRowKey('rank|officer|merchant|')).toBe(toRowKey('trade|merchant|'));
    expect(toRowKey('trade|merchant|')).not.toBe(toRowKey('trade|merchant'));
  });
});
