import { describe, expect, it } from 'vitest';
import { toRecordCard } from './recordCard';

const uri = 'https://data.globalise.huygens.knaw.nl/hdl:20.500.14722/thesaurus:16c0ecc0-2b8c-454c-850f-e494d3ca0587';

describe(toRecordCard.name, () => {
  it('shows the name of a value while its record is read, and says so', () => {
    expect(toRecordCard(uri, 'soldier', undefined, true)).toEqual({
      type: 'entity', title: 'soldier', properties: [{ label: 'Details', value: 'Loading…' }],
    });
  });

  it('says that the record could not be read, and still names the value', () => {
    expect(toRecordCard(uri, 'soldier', null, false)).toMatchObject({
      title: 'soldier', properties: [{ label: 'Details', value: 'The details could not be loaded.' }],
    });
  });

  it('shows what the record says: its label, its definition, and the way to its full card', () => {
    const record = {
      id: uri,
      type: 'Concept',
      prefLabel: [{ '@language': 'en', '@value': 'soldier' }],
      definition: [{ '@language': 'en', '@value': 'Warrior who serves for pay.' }],
    };

    const card = toRecordCard(uri, 'a name from the index', record, false);

    expect(card).toMatchObject({
      type: 'concept',
      title: 'soldier',
      openFullCardHref: '/hdl:20.500.14722/thesaurus:16c0ecc0-2b8c-454c-850f-e494d3ca0587',
    });
    expect(card.properties).toContainEqual({ label: 'Definition', value: 'Warrior who serves for pay.' });
  });
});
