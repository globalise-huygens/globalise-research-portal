import { describe, expect, it } from 'vitest';
import { toConceptEntry, toSchemeEntry, toThesaurusId } from './thesaurusRecords';

const address = (id: string) => `https://id.globalise.nl/hdl:20.500.14722/thesaurus:${id}`;

describe(toConceptEntry.name, () => {
  it('reads the concepts one level above a concept, not those further up, and its schemes', () => {
    const record = {
      broader: [{ id: address('military'), broader: [{ id: address('by-activity') }] }, { id: address('rank') }],
      inScheme: [{ id: address('occupations') }],
      topConceptOf: [],
    };
    expect(toConceptEntry(record)).toEqual({ broader: ['military', 'rank'], schemes: ['occupations'] });
  });

  it('puts a top concept in the scheme that it is the top of, once', () => {
    const record = { inScheme: [{ id: address('ships') }], topConceptOf: [{ id: address('ships') }, { id: address('vessels') }] };
    expect(toConceptEntry(record)).toEqual({ broader: [], schemes: ['ships', 'vessels'] });
  });
});

describe(toSchemeEntry.name, () => {
  it('reads the English label of a scheme, or else its Dutch one, and its top concepts', () => {
    const labels = [{ '@language': 'nl', '@value': 'Beroepen' }, { '@language': 'en', '@value': 'Occupations' }];
    expect(toSchemeEntry({ prefLabel: labels, hasTopConcept: [{ id: address('rank') }] })).toEqual({ label: 'Occupations', top: ['rank'] });
    expect(toSchemeEntry({ prefLabel: labels.slice(0, 1) }).label).toBe('Beroepen');
    expect(toSchemeEntry({ _label: 'Scheepstypen' }).label).toBe('Scheepstypen');
  });
});

describe(toThesaurusId.name, () => {
  it('is the part of an address after thesaurus:, and an id as it is', () => {
    expect(toThesaurusId(address('abc-1'))).toBe('abc-1');
    expect(toThesaurusId('thesaurus:abc-1')).toBe('abc-1');
    expect(toThesaurusId('abc-1')).toBe('abc-1');
  });
});
