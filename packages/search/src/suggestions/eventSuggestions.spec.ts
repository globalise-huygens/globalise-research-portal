import { describe, expect, it } from 'vitest';
import { findEvents, getEventHierarchy } from './eventSuggestions';

const labels = (text: string) => findEvents(text).map(({ label }) => label);

describe(findEvents.name, () => {
  it('finds an event type by its Dutch label, with its category after it', () => {
    expect(labels('betaling')).toEqual(['Payment', 'Possession, trade, finances']);
  });

  it('finds an event type by its English label or its name in the index', () => {
    expect(labels('payment')).toEqual(['Payment', 'Possession, trade, finances']);
    expect(labels('correspondenceEv')).toEqual(['Correspondence', 'Communication & meetings']);
  });

  it('finds a category by a word of its English or Dutch label', () => {
    expect(labels('finance')).toEqual(['Possession, trade, finances']);
    expect(labels('financiën')).toEqual(['Possession, trade, finances']);
    // A word that starts a word of a type too: the type, its category, and the category by its own label
    expect(labels('handel')).toEqual(['Symbolic act', 'Possession, trade, finances']);
  });

  it('lists the categories without a text, and nothing for a text that fits nothing', () => {
    expect(labels('')).toHaveLength(7);
    expect(labels('')[0]).toBe('Movement & transport');
    expect(labels('swaard')).toEqual([]);
  });

  it('writes a type by its name in the index and a category by its label', () => {
    const [payment, trade] = findEvents('betaling');

    expect(payment).toMatchObject({ field: 'event', id: 'Payment', value: 'Payment', also: 'Betaling', hasNarrower: false });
    expect(payment.paths).toEqual([[{ id: 'category:possession', label: 'Possession, trade, finances' }]]);
    expect(trade).toMatchObject({ id: 'category:possession', value: 'Possession, trade, finances', also: 'Bezit, handel, financiën', hasNarrower: true });
  });
});

describe(getEventHierarchy.name, () => {
  it('has the event types of a category below it', () => {
    const hierarchy = getEventHierarchy('category:possession')!;

    expect(hierarchy.of.label).toBe('Possession, trade, finances');
    expect(hierarchy.broader).toEqual([]);
    expect(hierarchy.narrower.map(({ label }) => label))
      .toEqual(['Acquisition', 'Declared acquisition', 'Payment', 'Purchase', 'Production', 'Possession', 'Obligation']);
  });

  it('lists the dynamic events of a category first, and then the static events that they lead to', () => {
    const kindsOf = (category: string) => getEventHierarchy(category)!.narrower.map(({ label, isState }) => [label, isState]);

    expect(kindsOf('category:possession').slice(-3)).toEqual([['Production', false], ['Possession', true], ['Obligation', true]]);
    expect(kindsOf('category:relations').slice(-3)).toEqual([['Act of authority', false], ['Relationship', true], ['Promise', true]]);
    expect(kindsOf('category:conflict')).toEqual([['Attack', false]]);
    expect(kindsOf('category:movement').at(-1)).toEqual(['Presence at a place', true]);
    // A category is neither
    expect(findEvents('').every(({ isState }) => isState === undefined)).toBe(true);
  });

  it('has the category of an event type above it', () => {
    const hierarchy = getEventHierarchy('Payment')!;

    expect(hierarchy.broader.map(({ label }) => label)).toEqual(['Possession, trade, finances']);
    expect(hierarchy.narrower).toEqual([]);
  });

  it('has nothing above a type without a category, and nothing for what is no event', () => {
    expect(getEventHierarchy('SymbolicAct')?.broader).toEqual([]);
    expect(getEventHierarchy('category:feest')).toBeUndefined();
    expect(getEventHierarchy('Feest')).toBeUndefined();
  });
});
