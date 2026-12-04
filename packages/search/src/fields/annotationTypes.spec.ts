import { describe, expect, it } from 'vitest';
import { findAnnotationType, findEventCategory, findEventType, findEventTypes } from './annotationTypes';

describe(findEventTypes.name, () => {
  it('finds an event type by its name or label, regardless of case', () => {
    expect(findEventTypes('Payment')).toEqual(['Payment']);
    expect(findEventTypes('correspondence')).toEqual(['CorrespondenceEvent']);
    expect(findEventTypes('CorrespondenceEvent')).toEqual(['CorrespondenceEvent']);
  });

  it('finds the event types of a category by its English or Dutch label', () => {
    expect(findEventTypes('Movement & transport')).toEqual(['Voyage', 'Move', 'PhysicalLocativeStatus']);
    expect(findEventTypes('verplaatsing en vervoer')).toEqual(findEventTypes('Movement & transport'));
    expect(findEventTypes('Possession, trade, finances')).toEqual([
      'Acquisition', 'DeclarativeAcquisition', 'Payment', 'Purchase', 'Production', 'OwnershipStatus', 'ObligationStatus',
    ]);
  });

  it('finds no event types for a category that the index has no types for yet', () => {
    expect(findEventTypes('Coercion, control, punishment')).toEqual([]);
  });

  it('does not know other values', () => {
    expect(findEventTypes('feest')).toBeUndefined();
    expect(findEventTypes('Place')).toBeUndefined();
  });
});

describe(findEventType.name, () => {
  it('finds an event type with its labels, and not a category', () => {
    expect(findEventType('betaling')).toMatchObject({ type: 'Payment', label: 'Payment', category: 'possession' });
    expect(findEventType('Movement & transport')).toBeUndefined();
  });
});

describe(findEventCategory.name, () => {
  it('finds an event category by its English or Dutch label, and not an event type', () => {
    expect(findEventCategory('movement & transport')).toBe('movement');
    expect(findEventCategory('Conflict en geweld')).toBe('conflict');
    expect(findEventCategory('Payment')).toBeUndefined();
  });
});

describe(findAnnotationType.name, () => {
  it('finds an annotation type regardless of case', () => {
    expect(findAnnotationType('humanmadeobject')).toBe('HumanMadeObject');
    expect(findAnnotationType('constructor')).toBeUndefined();
  });
});
