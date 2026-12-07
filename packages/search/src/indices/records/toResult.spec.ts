import { describe, expect, it } from 'vitest';
import { getLabelledIds, toRecordResult } from './toResult';

const uri = (id: string) => `https://id.globalise.nl/hdl:20.500.14722/${id}`;
const concept = (id: string) => uri(`thesaurus:${id}`);

describe(toRecordResult.name, () => {
  it('shows a record by its label, and opens it by its id', () => {
    const hit = {
      _index: 'ship-objects',
      _id: 'ship:DAS_ship1003',
      _source: { id: uri('ship:DAS_ship1003'), label: 'Mijdrecht', title: ['Meijdregt', 'Mijdrecht'] },
    };

    expect(toRecordResult('ships', hit)).toEqual({ id: uri('ship:DAS_ship1003'), type: 'ship', title: 'Mijdrecht', period: [], subline: [] });
  });

  it('shows a person, whose label is a placeholder, by the first name', () => {
    const hit = {
      _index: 'person-objects',
      _id: 'person:Person_26454',
      _source: { id: 'p', label: 'Person Identified by Person_26454', title: ['Hendrick Swaardecroon', 'Hendricus Zwaardecroon'] },
    };

    expect(toRecordResult('persons', hit)).toMatchObject({ type: 'person', title: 'Hendrick Swaardecroon' });
  });

  it('shows a record without names by its id', () => {
    expect(toRecordResult('ships', { _index: 'ship-objects', _id: 'ship:1' })).toMatchObject({ id: 'ship:1', title: 'ship:1' });
  });

  it('shows the years of a record: the earliest and the latest of all its dates', () => {
    const hit = {
      _index: 'person-objects',
      _id: 'person:1',
      _source: {
        dateBegin: ['1684-12-24T00:00:00', '1699-12-31T23:59:59'],
        dateEnd: ['1701-01-01T00:00:00', '1725-12-31T23:59:59'],
      },
    };

    expect(toRecordResult('persons', hit).period).toEqual(['1684', '1725']);
  });

  it('shows no date for a record without dates, and for a tab whose records have none', () => {
    expect(toRecordResult('ships', { _index: 'ship-objects', _id: 'ship:1', _source: { dateBegin: [], dateEnd: [] } }).period).toEqual([]);
    expect(toRecordResult('places', { _index: 'place-objects', _id: 'place:1', _source: {} }).period).toEqual([]);
  });

  it('names the occupations of a person and then the statuses, each once, by their labels', () => {
    const hit = {
      _index: 'person-objects',
      _id: 'person:1',
      _source: {
        personOccupation: [concept('director'), concept('merchant')],
        // Every occupation is among the statuses too
        personStatus: [concept('director'), concept('free'), concept('merchant')],
      },
    };
    const labels = new Map([[concept('director'), 'director'], [concept('merchant'), 'merchant'], [concept('free'), 'free person']]);

    expect(toRecordResult('persons', hit, labels).subline).toEqual(['director', 'merchant', 'free person']);
  });

  it('names three values at most, and says how many more there are', () => {
    const ids = ['a', 'b', 'c', 'd', 'e'].map(concept);
    const hit = { _index: 'person-objects', _id: 'person:1', _source: { personOccupation: ids.slice(0, 4), personStatus: ids } };
    const labels = new Map(ids.map((id, at) => [id, `label ${at + 1}`]));

    expect(toRecordResult('persons', hit, labels).subline).toEqual(['label 1', 'label 2', 'label 3', '+2']);
  });

  it('names a type by the record at the end of the way to it, once for all the ways to it', () => {
    const hit = {
      _index: 'person-objects',
      _id: 'person:1',
      _source: {
        personOccupation: ['thesaurus:trade|thesaurus:merchant', 'thesaurus:rank|thesaurus:officer|thesaurus:merchant', 'thesaurus:trade'],
        personStatus: ['thesaurus:trade|thesaurus:merchant'],
      },
    };
    const labels = new Map([['thesaurus:merchant', 'merchant'], ['thesaurus:trade', 'trade'], ['thesaurus:officer', 'officer']]);

    expect(toRecordResult('persons', hit, labels).subline).toEqual(['merchant', 'trade']);
    expect(getLabelledIds('persons', hit)).toEqual(['thesaurus:merchant', 'thesaurus:trade']);
  });

  it('names the types of a place and the places that it is part of, which the search looked up', () => {
    const hit = {
      _index: 'place-objects',
      _id: 'place:GLOB2_1851',
      // The places that a place names are not what it is part of: a fort names the town around it, a town its forts
      _source: { label: 'Batavia Castle', placeClassification: ['thesaurus:built|thesaurus:fort'], place: ['place:GLOB2_1365'] },
    };
    const labels = new Map([['thesaurus:fort', 'fortifications'], ['place:GLOB2_894_HUM_1', 'Jakarta'], ['place:GLOB2_894', 'Java'], ['place:GLOB2_1365', 'Waterpoort']]);

    // In the order of their names, whatever the order they were found in
    expect(toRecordResult('places', hit, labels, ['place:unknown', 'place:GLOB2_894', 'place:GLOB2_894_HUM_1']).subline)
      .toEqual(['fortifications', 'part of Jakarta, Java']);
    expect(toRecordResult('places', hit, labels).subline).toEqual(['fortifications']);
  });

  it('reads a field with one value, which the index holds without a list', () => {
    const hit = { _index: 'ship-objects', _id: 'ship:1', _source: { shipClassification: concept('fluit') } };

    expect(toRecordResult('ships', hit, new Map([[concept('fluit'), 'fluit']])).subline).toEqual(['fluit']);
  });

  it('leaves the line empty when a record has no values for it, or their labels are not known', () => {
    const typed = { _index: 'polity-objects', _id: 'polity:1', _source: { polityType: [concept('kingdom')] } };

    expect(toRecordResult('polities', typed).subline).toEqual([]);
    expect(toRecordResult('polities', { _index: 'polity-objects', _id: 'polity:2', _source: { polityType: [] } }).subline).toEqual([]);
  });

  it('names the other labels of a concept under its label, eight at most', () => {
    const soldier = { _index: 'thesaurus-objects', _id: 'thesaurus:1', _source: { label: 'soldier', title: ['soldaat', 'soldier', 'zoldaat', 'soldaat'] } };
    const many = { _index: 'thesaurus-objects', _id: 'thesaurus:2', _source: { label: 'a', title: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k'] } };

    expect(toRecordResult('concepts', soldier).subline).toEqual(['soldaat', 'zoldaat']);
    expect(toRecordResult('concepts', many).subline).toEqual(['b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', '+2']);
  });

  it('has no second line for a concept without other labels, and for a conversion', () => {
    const conceptHit = { _index: 'thesaurus-objects', _id: 'thesaurus:1', _source: { label: 'binna', title: ['binna'], description: ['A marriage.'] } };
    const conversion = { _index: 'conversion-objects', _id: 'conversion:1', _source: { label: 'Conversion of mark to gulden', title: ['Conversion of mark to gulden', 'another name'], conversionUnit: [concept('mark')] } };

    expect(toRecordResult('concepts', conceptHit).subline).toEqual([]);
    expect(toRecordResult('conversions', conversion, new Map([[concept('mark'), 'mark']])).subline).toEqual([]);
  });
});

describe(getLabelledIds.name, () => {
  it('asks for the labels of the values that a result names, not of those it only counts', () => {
    const ids = ['a', 'b', 'c', 'd'].map(concept);
    const hit = { _index: 'person-objects', _id: 'person:1', _source: { personOccupation: ids, personStatus: ids, place: [uri('place:1')] } };

    expect(getLabelledIds('persons', hit)).toEqual(ids.slice(0, 3));
  });

  it('asks for the labels of the types of a place, not of the places that it names', () => {
    const hit = { _index: 'place-objects', _id: 'place:1', _source: { placeClassification: [concept('fort')], place: ['place:2'] } };

    expect(getLabelledIds('places', hit)).toEqual([concept('fort')]);
  });

  it('asks for nothing for a tab without a second line', () => {
    expect(getLabelledIds('concepts', { _index: 'thesaurus-objects', _id: 'thesaurus:1', _source: { conceptScheme: [concept('scheme')] } })).toEqual([]);
  });
});
