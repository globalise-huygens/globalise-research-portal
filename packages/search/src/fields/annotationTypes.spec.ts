import { describe, expect, it } from 'vitest';
import { describeAnnotations, findAnnotationType, findEventTypes } from './annotationTypes';

describe(findEventTypes.name, () => {
  it('finds an event type by its name or label, regardless of case', () => {
    expect(findEventTypes('Payment')).toEqual(['Payment']);
    expect(findEventTypes('correspondence')).toEqual(['CorrespondenceEvent']);
    expect(findEventTypes('CorrespondenceEvent')).toEqual(['CorrespondenceEvent']);
  });

  it('finds the event types of a category by its English or Dutch label', () => {
    expect(findEventTypes('Movement & transport')).toEqual(['Voyage', 'Move', 'PhysicalLocativeStatus']);
    expect(findEventTypes('verplaatsing en vervoer')).toEqual(findEventTypes('Movement & transport'));
  });

  it('finds no event types for a category that the index has no types for yet', () => {
    expect(findEventTypes('Illness & death')).toEqual([]);
  });

  it('does not know other values', () => {
    expect(findEventTypes('feest')).toBeUndefined();
    expect(findEventTypes('Place')).toBeUndefined();
  });
});

describe(findAnnotationType.name, () => {
  it('finds an annotation type regardless of case', () => {
    expect(findAnnotationType('humanmadeobject')).toBe('HumanMadeObject');
    expect(findAnnotationType('constructor')).toBeUndefined();
  });
});

describe(describeAnnotations.name, () => {
  it('gives an entity the colour that the viewer gives it', () => {
    expect(describeAnnotations(['Place'])).toEqual({ family: 'location', label: 'Place' });
    expect(describeAnnotations(['Group'])).toEqual({ family: 'organisation', label: 'Organisation' });
  });

  it('shows an event as an event', () => {
    expect(describeAnnotations(['Payment'])).toEqual({ family: 'event', label: 'Payment' });
  });

  it('gives a part with more types the colour of the first entity, and names them all', () => {
    expect(describeAnnotations(['Payment', 'PersistentItem', 'Place'])).toEqual({ family: 'location', label: 'Place, Object, Payment' });
  });

  it('has nothing for a part without a known type', () => {
    expect(describeAnnotations([])).toBeUndefined();
    expect(describeAnnotations(['GLOB2_894'])).toBeUndefined();
  });
});
