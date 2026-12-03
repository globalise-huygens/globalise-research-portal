import { describe, expect, it } from 'vitest';
import type { LinkedArtNode } from '@globalise/common';
import { getObjectCardRouteRule, resolveObjectCardRoute } from './resolveObjectCardRoute';

const voyage = 'https://id.globalise.nl/hdl:20.500.14722/voyage:foo';
const reign = 'https://id.globalise.nl/hdl:20.500.14722/reign:foo';
const dynasty = 'https://id.globalise.nl/hdl:20.500.14722/dynasty:foo';
const ship = 'https://id.globalise.nl/hdl:20.500.14722/ship:bar';
const otherShip = 'https://id.globalise.nl/hdl:20.500.14722/ship:baz';
const polity = 'https://id.globalise.nl/hdl:20.500.14722/polity:bar';
const place = 'https://id.globalise.nl/hdl:20.500.14722/place:qux';

describe(getObjectCardRouteRule.name, () => {
  it('has no rule for a record that opens its own card', () => {
    expect(getObjectCardRouteRule(ship)).toBeUndefined();
  });
});

describe(resolveObjectCardRoute.name, () => {
  const voyageRule = getObjectCardRouteRule(voyage)!;
  const rulershipRule = getObjectCardRouteRule(reign)!;

  it('opens the ship that moved on the voyage', () => {
    expect(resolveObjectCardRoute(voyage, voyageMoving(ship, place), voyageRule))
      .toEqual({ uri: ship, focused: voyage });
  });

  it('opens the polity a reign ruled', () => {
    expect(resolveObjectCardRoute(reign, reignOver(polity), rulershipRule))
      .toEqual({ uri: polity, focused: reign });
  });

  it('opens the polity a dynasty ruled', () => {
    const rule = getObjectCardRouteRule(dynasty)!;
    const record = { ...reignOver(polity), id: dynasty };
    expect(resolveObjectCardRoute(dynasty, record, rule))
      .toEqual({ uri: polity, focused: dynasty });
  });

  it('accepts repeated references to the same polity', () => {
    const record = reignOver(polity, polity);
    expect(resolveObjectCardRoute(reign, record, rulershipRule).uri)
      .toBe(polity);
  });

  it('rejects a reign without a polity', () => {
    expect(() => resolveObjectCardRoute(reign, reignOver(), rulershipRule))
      .toThrow('exactly one polity');
  });

  it('rejects a dynasty linked to multiple polities', () => {
    const rule = getObjectCardRouteRule(dynasty)!;
    const record = {
      ...reignOver(polity, polity.replace('bar', 'baz')),
      id: dynasty,
    };
    expect(() => resolveObjectCardRoute(dynasty, record, rule))
      .toThrow('exactly one polity');
  });

  it('accepts the same ship recorded twice', () => {
    expect(resolveObjectCardRoute(voyage, voyageMoving(ship, ship), voyageRule).uri).toBe(ship);
  });

  it('rejects a voyage without ship', () => {
    expect(() => resolveObjectCardRoute(voyage, voyageMoving(), voyageRule)).toThrow('exactly one ship');
  });

  it('rejects a voyage with several ships', () => {
    expect(() => resolveObjectCardRoute(voyage, voyageMoving(ship, otherShip), voyageRule)).toThrow('exactly one ship');
  });

  it('rejects a missing record', () => {
    expect(() => resolveObjectCardRoute(voyage, null, voyageRule)).toThrow('could not be loaded');
  });
});

function voyageMoving(...ids: string[]): LinkedArtNode {
  return { id: voyage, type: 'Activity', moved: ids.map((id) => ({ id, type: 'HumanMadeObject' })) };
}

function reignOver(...ids: string[]): LinkedArtNode {
  return {
    id: reign,
    type: 'Sovereignty',
    had_subject_population: ids.map((id) => ({ id, type: 'Polity' })),
  };
}
