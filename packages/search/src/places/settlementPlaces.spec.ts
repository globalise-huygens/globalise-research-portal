import { describe, expect, it } from 'vitest';
import { toSettlementPlace } from './settlementPlaces';

describe(toSettlementPlace.name, () => {
  it('gives the place of a settlement, as the records of its documents name it', () => {
    expect(toSettlementPlace('Batavia')).toBe('place:GLOB2_894_HUM_1');
    expect(toSettlementPlace('Kaap de Goede Hoop')).toBe('place:GLOB_479');
  });

  it('has no place for a settlement that the file does not have', () => {
    expect(toSettlementPlace('Nieuw Nergenshuizen')).toBeUndefined();
    expect(toSettlementPlace('')).toBeUndefined();
  });
});
