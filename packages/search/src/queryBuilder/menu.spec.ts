import { describe, expect, it } from 'vitest';
import { getQuery } from '@knaw-huc/searchfield';
import { type FieldDefinition, fieldRegistry } from '../fields/fieldRegistry';
import { getQueryMessages } from '../indices/documents/queryMessages';
import { getItems, getMenu } from './menu';

const itemsOf = (row: string, fields?: readonly FieldDefinition[]) => getMenu(fields).find(({ label }) => label === row)?.items ?? [];
const labelsOf = (row: string, fields?: readonly FieldDefinition[]) => itemsOf(row, fields).map(({ label }) => label);
const thing = (label: string, fields?: readonly FieldDefinition[]) => itemsOf('Mentions', fields).find((item) => item.label === label)!;

describe(getMenu.name, () => {
  it('has a row for the keywords, how terms combine, the mentions, the metadata of documents and the translation', () => {
    expect(getMenu().map(({ label }) => label)).toEqual(['Keywords', 'Combine', 'Mentions', 'Document metadata', 'Translation']);
    expect(labelsOf('Keywords')).toEqual(['"exact phrase"', '"loose phrase"~1', '* any letters', '? one letter', 'similar~1']);
    expect(labelsOf('Combine')).toEqual(['AND', 'OR', 'NOT', '( )', 'within N words', 'not as a …']);
    expect(getMenu().every(({ hint }) => hint.length > 10)).toBe(true);
  });

  it('lists the mentions per thing, and the fields of the documents as they are written', () => {
    expect(labelsOf('Mentions')).toEqual(['Person', 'Place', 'Ship', 'Organisation', 'Event', 'Concept']);
    expect(labelsOf('Document metadata')).toEqual(['title:', 'year:', 'doctype:', 'archive:', 'inventory:', 'settlement:']);
    expect(labelsOf('Translation')).toEqual(['translation:( … )']);
  });

  it('gives a thing its own field and the fields that belong to it, as its second level', () => {
    expect(thing('Person').fields?.map(({ label }) => label)).toEqual(['person:', 'profession:', 'status:', 'identity:', 'role:']);
    expect(thing('Place').fields?.map(({ label }) => label)).toEqual(['place:', 'origin:', 'country:', 'polity:']);
    // What a concept is in belongs to the concept, and is no metadata of a document
    expect(thing('Concept').fields?.map(({ label }) => label)).toEqual(['concept:', 'scheme:', 'collection:']);
    expect(thing('Ship').fields?.map(({ label }) => label)).toEqual(['ship:', 'voyage:']);
    expect(thing('Event').fields?.map(({ label }) => label)).toEqual(['event:']);
    // The thing writes its own field
    expect(thing('Person')).toMatchObject({ field: 'person', edit: { do: 'field', name: 'person' }, example: 'person:adriaan' });
  });

  it('says in which ways a mention can be searched: a known record, any of the kind, a word in the mentions', () => {
    expect(thing('Person').ways).toEqual([
      { label: 'A known person', code: 'person:', edit: { do: 'field', name: 'person' } },
      { label: 'Any person', code: 'person:*', edit: { do: 'term', text: 'person:*', field: 'person' } },
      { label: 'A word in person mentions', code: 'person:*…*', edit: { do: 'field', name: 'person', wildcards: true } },
    ]);
    expect(thing('Place').fields?.[1].ways?.map(({ code }) => code)).toEqual(['origin:', 'origin:*', 'origin:*…*']);
    // An event is picked from the tree; the other way is any event
    expect(thing('Event').ways?.map(({ code }) => code)).toEqual(['event:*']);
    expect(thing('Person').fields?.[1].ways).toBeUndefined();
    // Polities are not tagged themselves, and a title is no mention
    expect(thing('Place').fields?.[2].ways).toBeUndefined();
    expect(itemsOf('Document metadata')[0].ways).toBeUndefined();
  });

  it('says which fields have their values in a hierarchy', () => {
    const withTree = getItems(getMenu()).filter(({ hasTree }) => hasTree).map(({ field }) => field);

    expect(withTree).toEqual(['profession', 'status', 'identity', 'event', 'concept', 'doctype']);
    // Their values are picked in the menu, so the bar does not list them too
    expect(thing('Event').edit).toEqual({ do: 'field', name: 'event', picksElsewhere: true });
  });

  it('has every field of the registry but those of the earlier query language', () => {
    const inMenu = getItems(getMenu()).flatMap(({ field }) => field ?? []);

    expect(inMenu.sort()).toEqual(fieldRegistry.filter(({ earlier }) => !earlier).map(({ name }) => name).sort());
    expect(inMenu).not.toContain('placeId');
  });

  it('gets a field that is added to the registry: as a thing, or with the thing that it belongs to', () => {
    const commodity: FieldDefinition = {
      name: 'commodity', label: 'Commodity', kind: 'category', explanation: 'A commodity in the text.',
      example: 'commodity:peper', search: { documents: { by: 'annotation', annotationType: 'Commodity' } },
    };
    const shipType: FieldDefinition = { ...commodity, name: 'shiptype', label: 'Ship type', partOf: 'ship' };

    expect(labelsOf('Mentions', [...fieldRegistry, commodity])).toContain('Commodity');
    expect(thing('Commodity', [...fieldRegistry, commodity]))
      .toMatchObject({ explanation: 'A commodity in the text.', example: 'commodity:peper', edit: { do: 'field', name: 'commodity' } });
    expect(thing('Ship', [...fieldRegistry, shipType]).fields?.map(({ label }) => label)).toEqual(['ship:', 'voyage:', 'shiptype:']);
    // Without the thing that it belongs to, a field is listed by itself
    expect(labelsOf('Mentions', [shipType])).toEqual(['Ship type']);
  });

  it('leaves out a row without fields', () => {
    const withoutTranslation = fieldRegistry.filter(({ kind }) => kind !== 'translation');

    expect(getMenu(withoutTranslation).map(({ label }) => label)).toEqual(['Keywords', 'Combine', 'Mentions', 'Document metadata']);
  });

  it('gives every item an explanation of one line, and an example that can be searched', () => {
    const items = getItems(getMenu()).filter(({ unavailable }) => !unavailable);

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
