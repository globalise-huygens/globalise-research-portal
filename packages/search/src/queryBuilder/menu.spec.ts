import { describe, expect, it } from 'vitest';
import { getQuery } from '@knaw-huc/searchfield';
import { type FieldDefinition, fieldRegistry } from '../fields/fieldRegistry';
import { getQueryMessages } from '../indices/documents/queryMessages';
import { getMenu } from './menu';

const labelsOf = (row: string, fields?: readonly FieldDefinition[]) =>
  getMenu(fields).find(({ label }) => label === row)?.items.map(({ label }) => label);

describe(getMenu.name, () => {
  it('has a row for how words match, how terms combine, the documents, the mentions and the translation', () => {
    expect(getMenu().map(({ label }) => label)).toEqual(['Match', 'Combine', 'Documents', 'Mentions', 'Translation']);
    expect(labelsOf('Match')).toEqual(['"exact phrase"', '* any letters', '? one letter', 'similar~1']);
    expect(labelsOf('Combine')).toEqual(['AND', 'OR', 'NOT', '( )', 'within N words', 'not as a …']);
  });

  it('lists the fields of the registry: the persons with their properties first', () => {
    expect(labelsOf('Documents')).toEqual(['title:', 'year:', 'doctype:', 'archive:', 'inventory:', 'settlement:']);
    expect(labelsOf('Mentions')).toEqual([
      'person:', 'profession:', 'status:', 'identity:', 'role:',
      'place:', 'ship:', 'organisation:', 'polity:', 'voyage:', 'event:', 'concept:',
    ]);
    expect(labelsOf('Translation')).toEqual(['translation:( … )']);
  });

  it('has every field of the registry but those of the earlier query language', () => {
    const inMenu = getMenu().flatMap(({ items }) => items).flatMap(({ field }) => field ?? []);

    expect(inMenu.sort()).toEqual(fieldRegistry.filter(({ earlier }) => !earlier).map(({ name }) => name).sort());
    expect(inMenu).not.toContain('placeId');
  });

  it('gets a field that is added to the registry', () => {
    const commodity: FieldDefinition = {
      name: 'commodity', label: 'Commodity', kind: 'category', explanation: 'A commodity in the text.',
      example: 'commodity:peper', search: { documents: { by: 'annotation', annotationType: 'Commodity' } },
    };

    expect(labelsOf('Mentions', [...fieldRegistry, commodity])).toContain('commodity:');
    expect(getMenu([...fieldRegistry, commodity]).flatMap(({ items }) => items).find(({ field }) => field === 'commodity'))
      .toMatchObject({ explanation: 'A commodity in the text.', example: 'commodity:peper', edit: { do: 'field', name: 'commodity' } });
  });

  it('leaves out a row without fields', () => {
    const withoutTranslation = fieldRegistry.filter(({ kind }) => kind !== 'translation');

    expect(getMenu(withoutTranslation).map(({ label }) => label)).toEqual(['Match', 'Combine', 'Documents', 'Mentions']);
  });

  it('gives every item an explanation of one line, and an example that can be searched', () => {
    const items = getMenu().flatMap(({ items }) => items).filter(({ unavailable }) => !unavailable);

    expect(items.length).toBeGreaterThan(25);
    for (const { label, explanation, example } of items) {
      expect(explanation, label).toMatch(/^[^\n]{10,200}$/);
      const { query, diagnostics } = getQuery(example!, { fields: fieldRegistry });
      expect([...diagnostics, ...getQueryMessages(query ?? undefined).errors], label).toEqual([]);
    }
  });

  it('says of the translation that it can’t be searched, as long as the index has no field for it', () => {
    const [translation] = getMenu().find(({ label }) => label === 'Translation')!.items;

    expect(translation).toMatchObject({
      unavailable: 'Translations are not searchable yet.',
      edit: { do: 'field', name: 'translation', brackets: true },
    });
  });
});
