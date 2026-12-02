import { describe, expect, it } from 'vitest';
import { getPillColor } from './pillPresentation';

describe(getPillColor.name, () => {
  it('is the colour of the annotations of the type, by a field name or an alias, regardless of case', () => {
    expect(getPillColor('person')).toBe('var(--annotation-person)');
    expect(getPillColor('Place')).toBe('var(--annotation-location)');
    expect(getPillColor('organization')).toBe('var(--annotation-organisation)');
    expect(getPillColor('occupation')).toBe('var(--annotation-concept)');
    expect(getPillColor('event')).toBe('var(--annotation-event)');
  });

  it('has no colour for a type that is no field, or a field that is not shown as a pill', () => {
    expect(getPillColor('constructor')).toBeUndefined();
    expect(getPillColor('title')).toBeUndefined();
  });
});
