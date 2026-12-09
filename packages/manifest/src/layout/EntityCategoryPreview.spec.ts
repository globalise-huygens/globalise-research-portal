import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { WrappingPopoverCardProps } from '@globalise/design';
import { describe, expect, it, vi } from 'vitest';
import { EntityCategoryPreview } from '@globalise/object-card';

vi.mock('@globalise/design', async (importOriginal) => ({
  ...await importOriginal<typeof import('@globalise/design')>(),
  WrappingPopoverCard: PopoverCardStub,
}));

function PopoverCardStub({ trigger, content }: WrappingPopoverCardProps) {
  return createElement('div', null, trigger({}), content);
}

describe('EntityCategoryPreview', () => {
  it('links the NER card and appellative subject concept using resolved labels', () => {
    const uri = 'https://data.globalise.huygens.knaw.nl/hdl:20.500.14722/thesaurus:loc_adj';
    const conceptUri = 'https://data.globalise.huygens.knaw.nl/hdl:20.500.14722/thesaurus:179d998f-e0aa-41b7-ac8b-437c21d2d6de';
    const nerUri = 'https://id.globalise.nl/hdl:20.500.14722/thesaurus:ner';
    const client = new QueryClient();
    client.setQueryData(['entity-resource', uri], {
      id: uri,
      type: 'Concept',
      _label: 'Do not use this label',
      prefLabel: [{ '@language': 'en', '@value': 'Derived location form' }],
      definition: [{ '@language': 'en', '@value': 'A form derived from a place name.' }],
      broader: [{ id: nerUri, type: 'Concept', _label: 'Do not use this broader label' }],
    });
    client.setQueryData(['entity-resource', conceptUri], {
      id: conceptUri,
      type: 'Concept',
      prefLabel: [{ '@language': 'en', '@value': 'Place' }],
    });
    client.setQueryData(['entity-resource', nerUri], {
      id: nerUri,
      type: 'Concept',
      prefLabel: [{ '@language': 'en', '@value': 'NER tags' }],
    });

    const markup = renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client },
      createElement(EntityCategoryPreview, {
        data: { uri, conceptUri, isAppellativeSubject: true },
        label: 'Location form',
        children: () => createElement('button', null, 'Info'),
      }),
    ));

    expect(markup).toContain('Derived location form');
    expect(markup).toContain('A form derived from a place name.');
    expect(markup).toContain('Appellative subject concept');
    expect(markup).toContain('Place');
    expect(markup).toContain('href="/hdl:20.500.14722/thesaurus:loc_adj"');
    expect(markup).toContain('href="/hdl:20.500.14722/thesaurus:179d998f-e0aa-41b7-ac8b-437c21d2d6de"');
    expect(markup).toContain('href="/hdl:20.500.14722/thesaurus:ner"');
    expect(markup).not.toContain('Do not use this label');
  });

  it('keeps the URI clickable when concept details cannot be resolved', () => {
    const uri = 'https://data.globalise.huygens.knaw.nl/hdl:20.500.14722/thesaurus:missing';
    const client = new QueryClient();
    client.setQueryData(['entity-resource', uri], null);

    const markup = renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client },
      createElement(EntityCategoryPreview, {
        data: { uri },
        label: 'Missing category',
        children: () => createElement('button', null, 'Info'),
      }),
    ));

    expect(markup).toContain('Unable to load concept details.');
    expect(markup).toContain('href="/hdl:20.500.14722/thesaurus:missing"');
  });

  it('resolves a trigger label without using embedded labels', () => {
    const uri = 'https://data.globalise.huygens.knaw.nl/hdl:20.500.14722/thesaurus:per_name';
    const client = new QueryClient();
    client.setQueryData(['entity-resource', uri], {
      id: uri, type: 'Concept', prefLabel: 'Name of Person', _label: 'Untrusted label',
    });

    const markup = renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client },
      createElement(EntityCategoryPreview, {
        data: { uri },
        label: 'Classification',
        resolveTriggerLabel: true,
        children: (_, label) => createElement('span', null, label),
      }),
    ));

    expect(markup).toContain('Name of Person');
    expect(markup).not.toContain('Untrusted label');
  });
});
