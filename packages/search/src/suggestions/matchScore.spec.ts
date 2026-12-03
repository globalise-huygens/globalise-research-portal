import { describe, expect, it } from 'vitest';
import { findMatchingName, matchScore } from './matchScore';

describe(matchScore.name, () => {
  it('is highest for a name that is the text, also with something between brackets after it', () => {
    expect(matchScore(['koopman'], 'Koopman')).toBe(3);
    expect(matchScore(['koopman (voc)'], 'koopman')).toBe(3);
  });

  it('is lower for a name that starts with the text, and lower still for a later word that does', () => {
    expect(matchScore(['koopman-directeur'], 'koopman')).toBe(2);
    expect(matchScore(['opper koopman'], 'koop')).toBe(1);
    expect(matchScore(['Hendrick Swaardecroon'], 'hendrick swaa')).toBe(2);
    expect(matchScore(['Jan Pietersz Coen'], 'jan co')).toBe(1);
  });

  it('is 0 when a typed word starts no word of the name', () => {
    expect(matchScore(['merchant'], 'koop')).toBe(0);
    expect(matchScore(['Jan Coen'], 'jan piet')).toBe(0);
    expect(matchScore(['koopman'], '')).toBe(0);
  });

  it('takes the best of the names', () => {
    expect(matchScore(['merchant (voc)', 'koopman (voc)'], 'koopman')).toBe(3);
    expect(matchScore([], 'koopman')).toBe(0);
  });
});

describe(findMatchingName.name, () => {
  it('finds the first name in which every typed word starts a word', () => {
    expect(findMatchingName(['Hendricus Zwaardecroon', 'Hendrick Swaardecroon'], 'swaard')).toBe('Hendrick Swaardecroon');
    expect(findMatchingName(['Hendricus Zwaardecroon'], 'swaard')).toBeUndefined();
  });
});
