import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { EntityPreviewCard } from '@globalise/design';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LinkedArtNode } from '@globalise/common';
import { isInternalUri } from '../isInternalUri.ts';
import { getResourcePreview } from './ResourcePreviewModel.ts';
import { RelationLink } from './RelationLink.tsx';
import { fetchEntityResource } from './RelationValueResolver.ts';

const internalBase = 'https://data.globalise.huygens.knaw.nl/hdl:20.500.14722';
const canonicalBase = 'https://id.globalise.nl/hdl:20.500.14722';

afterEach(() => vi.unstubAllGlobals());

describe('getResourcePreview', () => {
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

    const preview = getResourcePreview(person, `${internalBase}/person:Person_1`);

    expect(preview.type).toBe('person');
    expect(preview.openFullCardHref).toContain('/object-card');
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
    expect(preview.openFullCardExternal).toBe(true);
    expect(preview.properties).toEqual([
      { label: 'Definition', value: 'A spice.' },
      { label: 'Alt label', value: 'Peper' },
      { label: 'Broader', value: '1 relation(s)' },
    ]);
  });

  it('uses internal object-card links for both GLOBALISE hosts', () => {
    const resource = { type: 'Concept', prefLabel: 'A concept' } as LinkedArtNode;
    for (const base of [internalBase, canonicalBase]) {
      const uri = `${base}/thesaurus:ner`;
      const preview = getResourcePreview(resource, uri);
      expect(preview.openFullCardHref).toContain(encodeURIComponent(uri));
      expect(preview.openFullCardExternal).toBe(false);
    }
    expect(isInternalUri('https://id.globalise.nl.example.org/concept')).toBe(false);
    expect(isInternalUri('not a URL')).toBe(false);
  });

  it('opens external preview title and action links in a new tab', () => {
    const uri = 'https://example.org/concept/pepper';
    const resource = { type: 'Concept', prefLabel: 'Pepper' } as LinkedArtNode;
    const markup = renderToStaticMarkup(createElement(EntityPreviewCard, {
      data: getResourcePreview(resource, uri),
    }));

    expect(markup.match(/target="_blank"/g)).toHaveLength(2);
    expect(markup.match(/rel="noopener noreferrer"/g)).toHaveLength(2);
    expect(markup).toContain('external-link-icon');
  });

  it('renders canonical relations as internal and unrelated URIs as external', () => {
    const client = new QueryClient();
    const internal = `${canonicalBase}/thesaurus:ner`;
    const external = 'https://example.org/concept/pepper';
    for (const uri of [internal, external]) {
      client.setQueryData(['entity-resource', uri], { type: 'Concept', prefLabel: 'Resolved name' });
    }
    const markup = renderToStaticMarkup(createElement(
      QueryClientProvider,
      { client },
      createElement('div', null,
        createElement(RelationLink, { node: { id: internal, type: 'Concept' } }),
        createElement(RelationLink, { node: { id: external, type: 'Concept' } }),
      ),
    ));

    expect(markup).toContain(encodeURIComponent(internal));
    expect(markup).toContain(`href="${external}"`);
    expect(markup.match(/target="_blank"/g)).toHaveLength(1);
    expect(markup).toContain('external-link-icon');
  });

  it('fetches canonical GLOBALISE relation details as JSON-LD', async () => {
    const uri = `${canonicalBase}/thesaurus:ner`;
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ id: uri, type: 'Concept' }),
    });
    vi.stubGlobal('fetch', fetch);

    await expect(fetchEntityResource(uri)).resolves.toMatchObject({ id: uri });
    expect(fetch).toHaveBeenCalledWith(`${uri}.json`, expect.any(Object));
  });
});
