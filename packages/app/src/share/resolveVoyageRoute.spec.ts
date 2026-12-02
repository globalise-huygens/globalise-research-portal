import { describe, expect, it } from 'vitest';
import type { LinkedArtNode } from '@globalise/common';
import { resolveVoyageRoute } from './resolveVoyageRoute';

const uri = 'https://id.globalise.nl/hdl:20.500.14722/voyage:foo';
const ship = 'https://id.globalise.nl/hdl:20.500.14722/ship:bar';
const otherShip = 'https://id.globalise.nl/hdl:20.500.14722/ship:baz';
const place = 'https://id.globalise.nl/hdl:20.500.14722/place:qux';

describe(resolveVoyageRoute.name, () => {
  it('opens the ship that moved on the voyage', () => {
    expect(resolveVoyageRoute(uri, voyageMoving(ship, place))).toEqual({ ship, voyage: uri });
  });

  it('accepts the same ship recorded twice', () => {
    expect(resolveVoyageRoute(uri, voyageMoving(ship, ship)).ship).toBe(ship);
  });

  it('rejects a voyage without ship', () => {
    expect(() => resolveVoyageRoute(uri, voyageMoving())).toThrow('exactly one ship');
  });

  it('rejects a voyage with several ships', () => {
    expect(() => resolveVoyageRoute(uri, voyageMoving(ship, otherShip))).toThrow('exactly one ship');
  });

  it('rejects a missing voyage record', () => {
    expect(() => resolveVoyageRoute(uri, null)).toThrow('could not be loaded');
  });
});

function voyageMoving(...ids: string[]): LinkedArtNode {
  return { id: uri, type: 'Activity', moved: ids.map((id) => ({ id, type: 'HumanMadeObject' })) };
}
