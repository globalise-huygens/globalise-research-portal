import { describe, expect, it } from 'vitest';
import { findEvents, getEventHierarchy } from './eventSuggestions';

const labels = (text: string) => findEvents(text).map(({ label }) => label);

describe(findEvents.name, () => {
  it('finds an event type by its Dutch label, with its category after it', () => {
    expect(labels('betaling')).toEqual(['Payment', 'Trade & finance']);
  });

  it('finds an event type by its English label or its name in the index', () => {
    expect(labels('payment')).toEqual(['Payment', 'Trade & finance']);
    expect(labels('correspondenceEv')).toEqual(['Correspondence', 'Communication & meetings']);
  });

  it('finds a category by a word of its English or Dutch label', () => {
    expect(labels('finance')).toEqual(['Trade & finance']);
    expect(labels('financiën')).toEqual(['Trade & finance']);
    // A word that starts a word of a type too: the type, its category, and the category by its own label
    expect(labels('handel')).toEqual(['Symbolic act', 'Trade & finance']);
  });

  it('lists the categories without a text, and nothing for a text that fits nothing', () => {
    expect(labels('')).toHaveLength(10);
    expect(labels('')[0]).toBe('Movement & transport');
    expect(labels('swaard')).toEqual([]);
  });

  it('writes a type by its name in the index and a category by its label', () => {
    const [payment, trade] = findEvents('betaling');

    expect(payment).toMatchObject({ field: 'event', id: 'Payment', value: 'Payment', also: 'Betaling', hasNarrower: false });
    expect(payment.paths).toEqual([[{ id: 'category:trade', label: 'Trade & finance' }]]);
    expect(trade).toMatchObject({ id: 'category:trade', value: 'Trade & finance', also: 'Handel en financiën', hasNarrower: true });
  });
});

describe(getEventHierarchy.name, () => {
  it('has the event types of a category below it', () => {
    const hierarchy = getEventHierarchy('category:trade')!;

    expect(hierarchy.of.label).toBe('Trade & finance');
    expect(hierarchy.broader).toEqual([]);
    expect(hierarchy.narrower.map(({ label }) => label)).toEqual(['Payment', 'Purchase', 'Production', 'Obligation']);
  });

  it('lists the dynamic events of a category first, and then the static events that they lead to', () => {
    const kindsOf = (category: string) => getEventHierarchy(category)!.narrower.map(({ label, isState }) => [label, isState]);

    expect(kindsOf('category:trade')).toEqual([['Payment', false], ['Purchase', false], ['Production', false], ['Obligation', true]]);
    expect(kindsOf('category:relations')).toEqual([['Agreement', false], ['Relationship', true], ['Promise', true]]);
    expect(kindsOf('category:movement').at(-1)).toEqual(['Presence at a place', true]);
    // A category is neither
    expect(findEvents('').every(({ isState }) => isState === undefined)).toBe(true);
  });

  it('has the category of an event type above it', () => {
    const hierarchy = getEventHierarchy('Payment')!;

    expect(hierarchy.broader.map(({ label }) => label)).toEqual(['Trade & finance']);
    expect(hierarchy.narrower).toEqual([]);
  });

  it('has nothing above a type without a category, and nothing for what is no event', () => {
    expect(getEventHierarchy('SymbolicAct')?.broader).toEqual([]);
    expect(getEventHierarchy('category:feest')).toBeUndefined();
    expect(getEventHierarchy('Feest')).toBeUndefined();
  });
});
