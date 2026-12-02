import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { EntityTypeBadge } from '../EntityTypeBadge.tsx';
import { getOrganisationTitle } from './OrganisationModel.ts';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { OrganisationRecord } from './OrganisationRecord.tsx';

it('shows the source and linked organisation instead of a technical match label', () => {
  const client = new QueryClient();
  const record = {
    type: 'SimilarityStatus',
    ascribes_similarity_target: [{
      type: 'Group', id: 'https://www.wikidata.org/entity/Q170073',
      _label: 'Dutch East India Company',
    }],
    ascribes_similarity_relation: [{ type: 'Type', _label: 'has exact match' }],
  };
  const markup = renderToStaticMarkup(createElement(QueryClientProvider,
    { client }, createElement(OrganisationRecord, { record })));
  expect(markup).toContain('Wikidata');
  expect(markup).toContain('Dutch East India Company');
  expect(markup).toContain('https://www.wikidata.org/entity/Q170073');
  expect(markup).not.toContain('has exact match');
  client.clear();
});

it('uses organisation for the UI badge while preserving recorded official-name spelling', () => {
  const badge = renderToStaticMarkup(createElement(EntityTypeBadge, { type: 'organization' }));
  expect(badge).toContain('>organisation<');
  expect(badge).not.toContain('>organization<');
  expect(getOrganisationTitle({ type: 'Group', prefLabel: 'World Health Organization' }))
    .toBe('World Health Organization');
});
