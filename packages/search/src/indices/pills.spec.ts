import { describe, expect, it } from 'vitest';
import { isOwnRecord, toLookupKey, toRecordId } from './pills';

describe(toRecordId.name, () => {
  it('reads the document and the local id from the id of a record', () => {
    expect(toRecordId('https://id.globalise.nl/hdl:20.500.14722/place:GLOB2_894')).toEqual({ documentId: 'place:GLOB2_894', localId: 'GLOB2_894' });
    expect(toRecordId('https://id.globalise.nl/hdl:20.500.14722/thesaurus:e0c5801f-60f4-4a54-bd3b-9f40a8f78e3e').localId).toBe('e0c5801f-60f4-4a54-bd3b-9f40a8f78e3e');
  });

  it('takes an id that is no url as it is', () => {
    expect(toRecordId('Person_26454')).toEqual({ documentId: 'Person_26454', localId: 'Person_26454' });
    expect(toRecordId('thesaurus:abc')).toEqual({ documentId: 'thesaurus:abc', localId: 'abc' });
  });
});

describe('isOwnRecord', () => {
  it('is a record by its address with us, or by an id that is no address', () => {
    expect(isOwnRecord('https://id.globalise.nl/hdl:20.500.14722/place:GLOB2_894')).toBe(true);
    expect(isOwnRecord('thesaurus:abc')).toBe(true);
    expect(isOwnRecord('Person_26454')).toBe(true);
  });

  it('is not a place by its address at GeoNames', () => {
    expect(isOwnRecord('http://sws.geonames.org/2673730/')).toBe(false);
  });
});

describe(toLookupKey.name, () => {
  it('is the same for a text in any case, and differs per field', () => {
    expect(toLookupKey('profession', { kind: 'text', text: 'Koopman' })).toBe(toLookupKey('profession', { kind: 'text', text: 'koopman' }));
    expect(toLookupKey('profession', { kind: 'text', text: 'koopman' })).not.toBe(toLookupKey('status', { kind: 'text', text: 'koopman' }));
  });
});
