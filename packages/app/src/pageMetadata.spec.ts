import { describe, expect, it } from 'vitest';
import { contentPageMetadata } from './pageMetadata';

describe('content page metadata', () => {
  it('uses the editorial title and summary for a content page', () => {
    expect(contentPageMetadata({ page: { meta: {
      title: 'Working with the archives', summary: 'A guide to the sources.', type: 'guide',
    } } })).toEqual({
      title: 'Working with the archives · Globalise',
      description: 'A guide to the sources.',
      type: 'article',
      structuredData: {
        '@context': 'https://schema.org',
        '@type': 'Article',
        name: 'Working with the archives',
        headline: 'Working with the archives',
        description: 'A guide to the sources.',
      },
    });
  });

  it('uses the Globalise spelling in metadata from older editorial content', () => {
    const metadata = contentPageMetadata({ page: { meta: {
      title: 'The GLOBALISE project', summary: 'News from GLOBALISE.', type: 'page',
    } } });
    expect(metadata.title).toBe('The Globalise project · Globalise');
    expect(metadata.description).toBe('News from Globalise.');
    expect(metadata.structuredData?.name).toBe('The Globalise project');
  });

  it('identifies archived blog posts as articles', () => {
    expect(contentPageMetadata({ page: { meta: {
      title: 'Project news', summary: 'An update.', type: 'archived-post',
    } } }).type).toBe('article');
  });

  it('uses the editorial hero image and its alt text', () => {
    expect(contentPageMetadata({ page: { meta: {
      title: 'Project news', hero: { src: '/assets/hero.jpg', alt: 'A handwritten record' },
    } } }).image).toEqual({ src: '/assets/hero.jpg', alt: 'A handwritten record' });
  });

  it('uses the page title when the hero has no alt text', () => {
    expect(contentPageMetadata({ page: { meta: {
      title: 'Project news', hero: { src: '/assets/hero.jpg' },
    } } }).image?.alt).toBe('Project news');
  });

  it('leaves the default card available when no usable hero exists', () => {
    for (const hero of [null, {}, { src: '' }]) {
      expect(contentPageMetadata({ page: { meta: { title: 'Guide', hero } } }).image).toBeUndefined();
    }
  });

  it('handles unavailable loader data without leaking another page title', () => {
    for (const data of [undefined, null, {}, { page: null }, { page: { meta: {} } }]) {
      expect(contentPageMetadata(data)).toEqual({ title: 'Globalise' });
    }
  });
});
