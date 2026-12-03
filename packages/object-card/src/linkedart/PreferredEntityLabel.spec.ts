import { describe, expect, it } from 'vitest';
import { type LinkedArtNode } from '@globalise/common';
import { getShipTitle } from './ship/ShipModel.ts';
import { getPlaceTitle } from './place/PlaceModel.ts';

const nameRecord = (name: string): LinkedArtNode => ({
  type: 'AppellativeStatus',
  ascribes_appellation: { type: 'Name', content: name },
});

for (const [kind, title] of [['ship', getShipTitle], ['place', getPlaceTitle]] as const) {
  describe(`${kind} preferred title`, () => {
    it('uses the preferred label before recorded names', () => {
      expect(title({
        type: 'Entity',
        prefLabel: [
          { '@language': 'nl', '@value': 'Voorkeursnaam' },
          { '@language': 'en', '@value': 'Preferred label' },
        ],
        is_appellative_subject_of: [nameRecord('First recorded name')],
      })).toBe('Preferred label');
    });

    it('uses a preferred appellation even when it is recorded last', () => {
      const preferred = nameRecord('Preferred name');
      preferred.ascribes_appellation = {
        type: 'Name',
        content: 'Preferred name',
        classified_as: { type: 'Type', id: 'http://vocab.getty.edu/aat/300404670' },
      };
      expect(title({
        type: 'Entity',
        is_appellative_subject_of: [nameRecord('Other name'), preferred],
      })).toBe('Preferred name');
    });

    it('uses the preferred status from DAS_ship0001 rather than its first variant', () => {
      const variant = nameRecord('Heenavenkerken?');
      variant.classified_as = [{
        type: 'Type', id: 'http://vocab.getty.edu/aat/300264273',
      }];
      const preferred = nameRecord("'s Heer Arendskerke");
      preferred.classified_as = [{
        type: 'Type', id: 'http://vocab.getty.edu/aat/300404670',
      }];
      expect(title({
        type: 'Entity',
        is_appellative_subject_of: [variant, preferred],
      })).toBe("'s Heer Arendskerke");
    });

    it('recognizes a preferred name in identified_by', () => {
      expect(title({
        type: 'Entity',
        identified_by: [{
          type: 'Name', content: 'Preferred direct name',
          classified_as: { type: 'Type', id: 'http://vocab.getty.edu/aat/300404670' },
        }],
        is_appellative_subject_of: [nameRecord('Other name')],
      })).toBe('Preferred direct name');
    });

    it('preserves English preference when preferred names have multiple languages', () => {
      const preferred = (content: string, language: string) => ({
        type: 'Name', content,
        language: [{ type: 'Language', id: `http://vocab.getty.edu/language/${language}` }],
        classified_as: [{ type: 'Type', id: 'http://vocab.getty.edu/aat/300404670' }],
      });
      expect(title({
        type: 'Entity',
        identified_by: [preferred('Nederlandse naam', 'nl'), preferred('English name', 'en')],
      })).toBe('English name');
    });

    it('keeps the recorded name fallback without a preferred label', () => {
      expect(title({
        type: 'Entity',
        prefLabel: ' ',
        is_appellative_subject_of: [nameRecord('Recorded name')],
      })).toBe('Recorded name');
    });
  });
}
