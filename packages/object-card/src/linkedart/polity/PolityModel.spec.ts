import { describe, expect, it } from 'vitest';
import type { LinkedArtNode } from '@globalise/common';
import { getPolityTitle } from './PolityModel.ts';
import { getRelationValue } from '../RelationValueModel.ts';

const preferred = { type: 'Type', id: 'http://vocab.getty.edu/aat/300404670' };
const name = (content: string): LinkedArtNode => ({ type: 'Name', content });
const status = (content: string): LinkedArtNode => ({ type: 'AppellativeStatus', ascribes_appellation: name(content) });

for (const [label, title] of [['card title', getPolityTitle], ['linked label', getRelationValue]] as const) {
  describe(`polity ${label}`, () => {
    it('uses the preferred status even if another name was recorded first', () => {
      expect(title({ type: 'Group', is_appellative_subject_of: [status('Alternative name'),
        { ...status('Preferred polity'), classified_as: [preferred] }] })).toBe('Preferred polity');
    });

    it('recognizes preference on the appellation itself', () => {
      expect(title({ type: 'Group', is_appellative_subject_of: [status('Alternative name'),
        { type: 'AppellativeStatus', ascribes_appellation: { ...name('Preferred polity'), classified_as: [preferred] } }] }))
        .toBe('Preferred polity');
    });

    it('prefers explicitly classified identified_by names over the first name', () => {
      expect(title({ type: 'Group', identified_by: [name('Other title'),
        { ...name('Preferred polity'), classified_as: [preferred] }] })).toBe('Preferred polity');
    });

    it('honors prefLabel and language preferences', () => {
      expect(title({ type: 'Group', prefLabel: [
        { '@language': 'nl', '@value': 'Nederlandse naam' },
        { '@language': 'en', '@value': 'English preferred label' },
      ], is_appellative_subject_of: [status('Other name')] })).toBe('English preferred label');
    });
  });
}

it('retains the recorded-name and missing-name fallbacks for polity titles', () => {
  expect(getPolityTitle({ type: 'Group', is_appellative_subject_of: [status('Recorded polity')] })).toBe('Recorded polity');
  expect(getPolityTitle({ type: 'Group' })).toBe('Name not recorded');
});
