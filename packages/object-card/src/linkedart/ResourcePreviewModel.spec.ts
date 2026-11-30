import { describe, expect, it } from 'vitest';
import { handle, idBase } from '@globalise/common/uri';
import type { LinkedArtNode } from '@globalise/common';
import { getResourcePreview } from './ResourcePreviewModel.ts';

describe('getResourcePreview', () => {
  it('uses the resolved preferred place name and excludes it from alternatives', () => {
    const place: LinkedArtNode = {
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
    const preview = getResourcePreview(place, `${idBase}/place:GLOB2_1912`);
    expect(preview.title).toBe('Middelburg (Netherlands)');
    expect(preview.properties).toEqual([{ label: 'Alt label', value: 'Middelburgh' }]);
  });

  it('previews a person with names and a birth date, linking to the object card', () => {
    const person = {
      type: 'Person',
      _label: 'Jan Jansz',
      identified_by: [
        { type: 'Name', content: 'Jan Jansz' },
        { type: 'Name', content: 'Johannes Janssen' },
      ],
      born: { type: 'Birth', timespan: { type: 'TimeSpan', begin_of_the_begin: '1650-03-01', end_of_the_end: '1650-03-01' } },
    } as unknown as LinkedArtNode;

    const preview = getResourcePreview(person, `${idBase}/person:Person_1`);

    expect(preview.type).toBe('person');
    expect(preview.openFullCardHref).toBe(`/${handle}/person:Person_1`);
    expect(preview.properties).toEqual([
      { label: 'Also called', value: 'Johannes Janssen' },
      { label: 'Born', value: '1650-03-01' },
    ]);
  });

  it('previews a concept with relations, linking to the external URI', () => {
    const concept = {
      type: 'Concept',
      altLabel: ['Peper'],
      definition: 'A spice.',
      broader: [{ type: 'Concept', id: 'spice' }],
    } as unknown as LinkedArtNode;
    const uri = 'https://example.org/concept/pepper';

    const preview = getResourcePreview(concept, uri, (nodes) => `${nodes.length} relation(s)`);

    expect(preview.openFullCardHref).toBe(uri);
    expect(preview.properties).toEqual([
      { label: 'Definition', value: 'A spice.' },
      { label: 'Alt label', value: 'Peper' },
      { label: 'Broader', value: '1 relation(s)' },
    ]);
  });
});
