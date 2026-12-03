import { describe, expect, it } from 'vitest';
import { toContentHref } from './toContentHref.ts';
import { toHref } from './toHref.ts';

describe(toHref.name, () => {
  it('builds the path with its url params', () => {
    const uri = 'https://example.org/a b';
    const href = toHref({ to: '/catalog', search: { uri } });
    expect(href).toBe('/catalog?uri=https%3A%2F%2Fexample.org%2Fa+b');
  });

  it('writes lists as repeated params', () => {
    const archives = ['1.04.02', '1.10.28'];
    const href = toHref({ to: '/search', search: { q: 'Batavia', ead: archives } });
    expect(href).toBe('/search?q=Batavia&ead=1.04.02&ead=1.10.28');
  });

  it('opens the search on a tab, with the facets of that tab', () => {
    const href = toHref({ to: '/search', search: { q: 'batavia', tab: 'ships', 'ships.type': ['fluit'] } });
    expect(href).toBe('/search?q=batavia&tab=ships&ships.type=fluit');
  });

  it('builds the bare path without url params', () => {
    const href = toHref({ to: '/map' });
    expect(href).toBe('/map');
  });
});

describe(`${toHref.name} types`, () => {
  it('rejects unknown url params, even next to known ones', () => {
    // @ts-expect-error qeury is no search url param
    toHref({ to: '/search', search: { q: 'Batavia', qeury: 'Batavia' } });
  });

  it('rejects url params of the wrong type', () => {
    // @ts-expect-error facets are lists
    toHref({ to: '/search', search: { ead: '1.04.02' } });
    // @ts-expect-error no such tab
    toHref({ to: '/search', search: { tab: 'letters' } });
  });

  it('rejects unknown paths', () => {
    // @ts-expect-error no such route
    toHref({ to: '/foo' });
  });

  it('rejects options that need the current page', () => {
    // @ts-expect-error relative paths need the current page
    toHref({ to: '..' });
    // @ts-expect-error keeping params needs the current page
    toHref({ to: '/search', search: true });
  });
});

describe(toContentHref.name, () => {
  it('encodes the slug as one path segment', () => {
    expect(toContentHref('a/b & c')).toBe('/content/a%2Fb%20%26%20c');
  });

  it('preserves the content search query', () => {
    expect(toContentHref('ambitions', { q: 'Dutch East India' }))
      .toBe('/content/ambitions?q=Dutch+East+India');
  });

  it('omits an undefined query', () => {
    expect(toContentHref('ambitions', { q: undefined }))
      .toBe('/content/ambitions');
  });
});
