import { describe, expect, it } from 'vitest';
import { contentStructuredData } from './contentStructuredData';

describe('editorial structured data', () => {
  it('describes archived blog posts using their recorded authors and original date', () => {
    expect(contentStructuredData({
      title: 'Archive news', type: 'archived-post', summary: 'A research update.',
      authors: ['Ada Example'], originalPublication: { date: '2025-08-01' },
    })).toEqual({
      '@context': 'https://schema.org', '@type': 'BlogPosting',
      name: 'Archive news', headline: 'Archive news', description: 'A research update.',
      author: [{ '@type': 'Person', name: 'Ada Example' }], datePublished: '2025-08-01',
    });
  });

  it.each(['guide', 'tutorial', 'theme'])('describes %s as Article without inventing dates or authors', (type) => {
    expect(contentStructuredData({ title: 'Guide', type })).toEqual({
      '@context': 'https://schema.org', '@type': 'Article', name: 'Guide', headline: 'Guide',
    });
  });

  it.each(['section', 'theme-index', 'resource-list', 'legal', 'page'])('keeps %s as WebPage', (type) => {
    expect(contentStructuredData({ title: 'About the project', type })['@type']).toBe('WebPage');
  });
});
