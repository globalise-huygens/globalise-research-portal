import { describe, expect, it } from 'vitest';
import { idBase, thesaurusBase } from '@globalise/common/uri';
import { getQuery } from '@knaw-huc/searchfield';
import { fieldRegistry } from './fieldRegistry';
import { toPillChoices } from './pillChoices';

const swaardecroon = { type: 'person', id: 'person:Person_26454', label: 'Hendrick Swaardecroon' };

describe(toPillChoices.name, () => {
  it('names a pill by the label of its field', () => {
    expect(toPillChoices(swaardecroon).typeLabel).toBe('Person');
    expect(toPillChoices({ type: 'profession', id: 'thesaurus:abc', label: 'koopman' }).typeLabel).toBe('Occupation');
  });

  it('knows a field by another name of it, regardless of case', () => {
    expect(toPillChoices({ type: 'Occupation', id: 'thesaurus:abc', label: 'koopman' }).any?.text).toBe('profession:koopman');
  });

  it('gives the address of the record of a pill, from either form of its id', () => {
    const uri = `${idBase}/person:Person_26454`;

    expect(toPillChoices(swaardecroon).recordUri).toBe(uri);
    expect(toPillChoices({ ...swaardecroon, id: 'https://id.globalise.nl/hdl:20.500.14722/person:Person_26454' }).recordUri).toBe(uri);
  });

  it('gives the address of the concept of a concept pill, whatever its field', () => {
    for (const type of ['concept', 'profession', 'status', 'identity', 'doctype']) {
      expect(toPillChoices({ type, id: 'thesaurus:abc', label: 'koopman' }).recordUri).toBe(`${thesaurusBase}abc`);
    }
  });

  it('has no record for a part of the archive', () => {
    const choices = toPillChoices({ type: 'archive', id: '1.04.02/1/1.1', label: 'Kamer Zeeland' });

    expect(choices.recordUri).toBeUndefined();
    expect(choices.any?.text).toBe('archive:"Kamer Zeeland"');
  });

  it('offers the pill itself, and everything with its label in the name', () => {
    const { specific, any } = toPillChoices(swaardecroon);

    expect(specific).toMatchObject({ label: 'This person', text: '@{person|person%3APerson_26454|Hendrick%20Swaardecroon}' });
    expect(any).toMatchObject({
      label: 'Any person whose name contains “Hendrick Swaardecroon”',
      text: 'person:"Hendrick Swaardecroon"',
    });
  });

  it('says what each way finds', () => {
    expect(toPillChoices(swaardecroon).specific.explanation).toBe('Only this record, however it is written in a text.');
    expect(toPillChoices({ type: 'status', id: 'thesaurus:abc', label: 'weduwe' }).specific.explanation).toBe('This concept, and every concept below it.');
    expect(toPillChoices(swaardecroon).any?.explanation).toBe('Every person with these words in the name, not only this one.');
  });

  it('writes a label of one word without quotes', () => {
    expect(toPillChoices({ type: 'place', id: 'place:GLOB2_894', label: 'Batavia' }).any?.text).toBe('place:Batavia');
  });

  it('only offers the pill itself for a field that the search does not know, or that takes no name', () => {
    for (const type of ['region', 'placeId', 'year', 'translation']) {
      const choices = toPillChoices({ type, id: 'GLOB2_894', label: 'Batavia' });

      expect(choices.any).toBeUndefined();
      expect(choices.recordUri).toBeUndefined();
      expect(choices.specific.text).toBe(`@{${type}|GLOB2_894|Batavia}`);
    }
    expect(toPillChoices({ type: 'region', id: 'x', label: 'y' }).typeLabel).toBe('region');
    expect(toPillChoices({ type: 'placeId', id: 'x', label: 'y' }).typeLabel).toBe('Place id');
  });

  // The card writes these in the bar: both have to be a query without problems
  it('offers texts that the query language reads without a problem, for every field', () => {
    const labels = ['Batavia', 'Hendrick Swaardecroon', 'Jan "de Oude" (1650)', 'tot slaaf gemaakt: man'];
    for (const field of fieldRegistry) {
      for (const label of labels) {
        const { specific, any } = toPillChoices({ type: field.name, id: 'thesaurus:abc', label });
        for (const text of [specific.text, ...(any ? [any.text] : [])]) {
          const { query, diagnostics } = getQuery(`peper ${text} nagelen`, { fields: fieldRegistry });

          expect(diagnostics, text).toEqual([]);
          expect(query, text).toMatchObject({ type: 'and' });
        }
      }
    }
  });
});
