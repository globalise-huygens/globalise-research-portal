import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import { EntityTypeBadge } from '../EntityTypeBadge.tsx';
import { getOrganisationTitle } from './OrganisationModel.ts';

it('uses organisation for the UI badge while preserving recorded official-name spelling', () => {
  const badge = renderToStaticMarkup(createElement(EntityTypeBadge, { type: 'organization' }));
  expect(badge).toContain('>organisation<');
  expect(badge).not.toContain('>organization<');
  expect(getOrganisationTitle({ type: 'Group', prefLabel: 'World Health Organization' }))
    .toBe('World Health Organization');
});
