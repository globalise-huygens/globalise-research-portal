import { describe, expect, it } from 'vitest';
import { idBase } from '@globalise/common/uri';
import { getRecordPageTitle } from './RecordPageTitle';

describe('record page title', () => {
  const person = `${idBase}/person:Person_1`;
  const concept = `${idBase}/thesaurus:foo`;

  it('names an entity by its card title and type', () => {
    const name = { type: 'Name', content: 'foo' };
    const record = { type: 'Person', identified_by: [name] };
    expect(getRecordPageTitle(person, record))
      .toBe('foo · Person · Globalise');
  });

  it('names a concept by its preferred label', () => {
    const record = { prefLabel: [{ '@value': 'bar' }] };
    expect(getRecordPageTitle(concept, record))
      .toBe('bar · Thesaurus · Globalise');
  });

  it('uses the id when the record is unavailable', () => {
    expect(getRecordPageTitle(person))
      .toBe('Person_1 · Person · Globalise');
  });
});
