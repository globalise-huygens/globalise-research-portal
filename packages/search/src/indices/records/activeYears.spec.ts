import { describe, expect, it } from 'vitest';
import type { LinkedArtNode } from '@globalise/common';
import { findVoyages, isRecordName, toActiveYears } from './activeYears';

const year = (from: number, to = from) => ({
  type: 'TimeSpan',
  begin_of_the_begin: `${from}-01-01T00:00:00`, end_of_the_begin: `${from}-12-31T23:59:59`,
  begin_of_the_end: `${to}-01-01T00:00:00`, end_of_the_end: `${to}-12-31T23:59:59`,
});
const voyage = (id: string, from: string, to: string): LinkedArtNode => ({
  id: `https://id.globalise.nl/hdl:20.500.14722/voyage:${id}`,
  type: 'Voyage',
  timespan: { type: 'TimeSpan', begin_of_the_begin: `${from}T00:00:00`, end_of_the_end: `${to}T23:59:59` },
});

// As the record of the Meerhuizen: built in 1714, wrecked in 1730, and its voyages as links
const meerhuizen: LinkedArtNode = {
  id: 'https://id.globalise.nl/hdl:20.500.14722/ship:DAS_ship0960',
  type: 'HumanMadeObject',
  produced_by: { type: 'Production', timespan: year(1714) },
  transformed_by: [{ type: 'Transformation', timespan: year(1730) }],
  is_appellative_subject_of: [{ type: 'AttributeAssignment', timespan: { type: 'TimeSpan' } }],
  moved_by: [
    { id: 'https://id.globalise.nl/hdl:20.500.14722/voyage:11603', type: 'Voyage' },
    { id: 'https://data.globalise.huygens.knaw.nl/hdl:20.500.14722/voyage:11674', type: 'Voyage' },
    { id: 'https://id.globalise.nl/hdl:20.500.14722/voyage:11603', type: 'Voyage' },
  ],
};

describe(isRecordName.name, () => {
  it('knows the name of a ship and of a voyage, in every form that the index has', () => {
    for (const name of ['ship:DAS_ship0960', 'ship:bgb_ship12', 'ship:monsoon_traders_ship7', 'ship:gzm_ship10_2']) {
      expect(isRecordName(name, 'ship'), name).toBe(true);
    }
    expect(isRecordName('voyage:11756', 'voyage')).toBe(true);
    expect(isRecordName('voyage:11756', 'ship')).toBe(false);
  });

  // The server makes an address of a name and reads it
  it('takes no name with a path, a query or anything else that leads elsewhere', () => {
    for (const name of ['ship:x/../../anything', 'ship:a/../ship:DAS_ship0001', 'ship:x?q=1', 'ship:x#y', 'ship:..', 'ship:a..b', 'ship:', 'ship:a b', 'ship:a%2Fb']) {
      expect(isRecordName(name, 'ship'), name).toBe(false);
    }
  });
});

describe(findVoyages.name, () => {
  it('names the voyages of a ship once each, from either address', () => {
    expect(findVoyages(meerhuizen)).toEqual(['voyage:11603', 'voyage:11674']);
  });

  it('has none for a ship without voyages, and skips what is no voyage of the portal', () => {
    expect(findVoyages({ type: 'HumanMadeObject' })).toEqual([]);
    expect(findVoyages({
      type: 'HumanMadeObject',
      moved_by: [
        { type: 'Voyage' }, { id: 'https://example.org/voyage:1', type: 'Voyage' }, { id: 'https://id.globalise.nl/hdl:20.500.14722/place:1', type: 'Place' }, 'text',
        { id: 'https://id.globalise.nl/hdl:20.500.14722/voyage:1/../../elsewhere', type: 'Voyage' },
      ],
    })).toEqual([]);
  });
});

describe(toActiveYears.name, () => {
  it('takes the first and the last year of what the record of a ship dates: also its wreck', () => {
    expect(toActiveYears(meerhuizen)).toEqual(['1714', '1730']);
  });

  it('takes the voyages with it, before the ship was built and after its last date', () => {
    const voyages = [voyage('11603', '1716-06-03', '1716-11-04'), voyage('1', '1712-12-26', '1713-04-18'), voyage('2', '1731-05-01', '1732-02-01')];

    expect(toActiveYears(meerhuizen, voyages)).toEqual(['1712', '1732']);
  });

  it('is one year for a ship with one date, as the Muiden with its purchase', () => {
    const muiden: LinkedArtNode = {
      type: 'HumanMadeObject',
      produced_by: { type: 'Production', timespan: null },
      changed_ownership_through: [{ type: 'Acquisition', timespan: year(1675) }],
    };

    expect(toActiveYears(muiden)).toEqual(['1675']);
  });

  it('has no years for a ship without a date', () => {
    expect(toActiveYears({ type: 'HumanMadeObject', identified_by: [{ type: 'Name', content: 'Zeelandia' }] })).toEqual([]);
  });

  it('leaves the dates of its sources out: a book about the ship has its own year', () => {
    const ship: LinkedArtNode = {
      ...meerhuizen,
      referred_to_by: [{ type: 'LinguisticObject', created_by: { type: 'Creation', timespan: year(1979) } }],
      produced_by: { type: 'Production', timespan: year(1714), referred_to_by: [{ type: 'LinguisticObject', timespan: year(1987) }] },
    };

    expect(toActiveYears(ship)).toEqual(['1714', '1730']);
  });
});
