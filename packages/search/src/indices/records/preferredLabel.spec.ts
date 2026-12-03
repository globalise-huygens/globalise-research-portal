import { describe, expect, it } from 'vitest';
import { toPreferredLabel } from './preferredLabel';

describe(toPreferredLabel.name, () => {
  it('is the label of the index', () => {
    expect(toPreferredLabel({ label: 'Jakarta', title: ['Batavia', 'Jakarta'] }, 'bat')).toBe('Jakarta');
  });

  it('is the name that matches the text when the label is a placeholder, as for persons', () => {
    const person = { label: 'Person Identified by Person_26454', title: ['Hendricus Zwaardecroon', 'Hendrick Swaardecroon'] };

    expect(toPreferredLabel(person, 'swaard')).toBe('Hendrick Swaardecroon');
    expect(toPreferredLabel(person, 'zwaard')).toBe('Hendricus Zwaardecroon');
  });

  it('is the first name when none matches or there is no label, and nothing without names', () => {
    expect(toPreferredLabel({ label: 'Person Identified by Person_1', title: ['Jan Coen'] }, 'piet')).toBe('Jan Coen');
    expect(toPreferredLabel({ title: ['Zeelandia'] }, 'zee')).toBe('Zeelandia');
    expect(toPreferredLabel({}, 'zee')).toBeUndefined();
  });
});
