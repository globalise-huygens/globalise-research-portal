import { describe, expect, it } from 'vitest';
import { toRecordResult } from './toResult';

describe(toRecordResult.name, () => {
  it('shows a record by its label, with its other names', () => {
    const hit = {
      _index: 'place-objects',
      _id: 'place:GLOB2_1010',
      _source: { id: 'https://id.globalise.nl/hdl:20.500.14722/place:GLOB2_1010', label: 'Kozhikode', title: ['Calicut', 'Kozhikode', 'Calicut'] },
    };

    expect(toRecordResult('places', hit)).toEqual({
      id: 'https://id.globalise.nl/hdl:20.500.14722/place:GLOB2_1010',
      type: 'place',
      title: 'Kozhikode',
      names: ['Calicut'],
    });
  });

  it('shows a person, whose label is a placeholder, by the first name', () => {
    const hit = {
      _index: 'person-objects',
      _id: 'person:Person_26454',
      _source: { id: 'p', label: 'Person Identified by Person_26454', title: ['Hendrick Swaardecroon', 'Hendricus Zwaardecroon'] },
    };

    expect(toRecordResult('persons', hit)).toMatchObject({ type: 'person', title: 'Hendrick Swaardecroon', names: ['Hendricus Zwaardecroon'] });
  });

  it('shows a record without names by its id', () => {
    expect(toRecordResult('ships', { _index: 'ship-objects', _id: 'ship:1' })).toEqual({ id: 'ship:1', type: 'ship', title: 'ship:1', names: [] });
  });

  it('shows a concept with its definition', () => {
    const hit = { _index: 'thesaurus-objects', _id: 'thesaurus:1', _source: { label: 'binna', title: ['binna'], description: ['A marriage.', 'Example.'] } };

    expect(toRecordResult('concepts', hit).description).toBe('A marriage.\n\nExample.');
  });
});
