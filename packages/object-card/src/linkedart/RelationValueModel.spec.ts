import { expect, it } from 'vitest';
import { getRelationValue, getResolvedRelationValue } from './RelationValueModel.ts';

it('resolves linked labels from the preferred status rather than the first name', () => {
  const place = {
    type: 'Place',
    is_appellative_subject_of: [
      {
        type: 'AppellativeStatus',
        ascribes_appellation: { type: 'Name', content: 'Middelburgh' },
      },
      {
        type: 'AppellativeStatus',
        classified_as: [{ type: 'Type', id: 'http://vocab.getty.edu/aat/300404670' }],
        ascribes_appellation: { type: 'Name', content: 'Middelburg (Netherlands)' },
      },
    ],
  };
  expect(getRelationValue(place)).toBe('Middelburg (Netherlands)');
  expect(getResolvedRelationValue(place)).toBe('Middelburg (Netherlands)');
});
