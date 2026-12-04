import { describe, expect, it } from 'vitest';
import { getQuery } from '@knaw-huc/searchfield';
import { fieldRegistry } from '../fields/fieldRegistry';
import { toFieldText, toPill } from './pillText';

const parse = (source: string) => getQuery(source, { fields: fieldRegistry });

describe(toPill.name, () => {
  it('writes a record as the pill that the parser reads back', () => {
    const pill = toPill('person', 'person:Person_26454', 'Hendrick Swaardecroon');

    expect(pill).toBe('@{person|person%3APerson_26454|Hendrick%20Swaardecroon}');
    expect(parse(pill)).toMatchObject({
      diagnostics: [],
      query: { type: 'entity', field: 'person', id: 'person:Person_26454', label: 'Hendrick Swaardecroon' },
    });
  });

  it('keeps a label with a bar, a bracket or an accent whole', () => {
    const pill = toPill('place', 'place:GLOB_661', 'Persia | Perzië {oud}');

    expect(parse(pill).query).toMatchObject({ type: 'entity', label: 'Persia | Perzië {oud}' });
  });
});

describe(toFieldText.name, () => {
  it('writes a word as it is, and anything else between quotes', () => {
    expect(toFieldText('event', 'Payment')).toBe('event:Payment');
    expect(toFieldText('event', 'Possession, trade, finances')).toBe('event:"Possession, trade, finances"');
    expect(toFieldText('settlement', 'Perzië')).toBe('settlement:Perzië');
  });

  it('writes a value that is the word of an operator between quotes, so that it is read as a value', () => {
    for (const word of ['AND', 'OR', 'NOT']) {
      const text = toFieldText('person', word);

      expect(text).toBe(`person:"${word}"`);
      expect(parse(`peper ${text} nagelen`).diagnostics).toEqual([]);
    }
    expect(toFieldText('person', 'Or')).toBe('person:Or');
  });

  it('writes a title that the parser reads back, also with a quote in it', () => {
    const text = toFieldText('title', 'Copie "secrete" missive (1722).');

    expect(parse(text)).toMatchObject({
      diagnostics: [],
      query: { type: 'field', field: 'title', clause: { type: 'phrase', value: 'Copie "secrete" missive (1722).' } },
    });
  });
});
