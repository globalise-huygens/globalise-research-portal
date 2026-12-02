import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import type { PageMeta } from '@globalise/content';
import { getContentIndexServer } from '@globalise/content/serve';
import { isBlogPost, recentBlogPosts } from './blogPost.ts';
import type { BlogPostMeta } from './blogPost.ts';
import { routeLoaders } from './routeLoaders.ts';

vi.mock('@globalise/content/serve', () => ({
  getContentIndexServer: vi.fn(),
  getContentPageServer: vi.fn(),
}));

const page: PageMeta = {
  title: 'Title',
  summary: 'Summary',
  type: 'archived-post',
  slug: 'post',
  status: 'draft',
  authors: [],
  featured: false,
  path: 'pages/about/archive/blog/post.md',
};

describe(isBlogPost.name, () => {
  it('selects archived posts in the blog directory and narrows their type', () => {
    const pages = [
      page,
      { ...page, type: 'page' },
      { ...page, path: 'pages/about/archive/mission.md' },
      { ...page, path: 'pages/about/archive/blog-other/post.md' },
    ];
    const posts = pages.filter(isBlogPost);

    expect(posts).toEqual([page]);
    expectTypeOf(posts).toEqualTypeOf<BlogPostMeta[]>();
  });

  describe('home route loader', () => {
    it('returns the complete index and recent blog posts', async () => {
      const section: PageMeta = {
        ...page,
        type: 'section',
        slug: 'research',
        path: 'pages/research.md',
      };
      const pages = [section, page];
      vi.mocked(getContentIndexServer).mockResolvedValueOnce(pages);
      const loader = routeLoaders['/'];
      expect(loader).toBeDefined();

      expect(await loader!({ params: {} })).toEqual({
        pages,
        recentPosts: [page],
      });
    });
  });

  describe(recentBlogPosts.name, () => {
    it('selects up to four blog posts in publication-date order', () => {
      const posts = [
        { ...page, slug: 'old', datePublished: '2021-01-01' },
        { ...page, slug: 'new', datePublished: '2025-01-01' },
        { ...page, slug: 'undated' },
        { ...page, slug: 'original', originalPublication: { url: 'https://example.com', date: '2024-01-01' } },
        { ...page, slug: 'middle', datePublished: '2023-01-01' },
        { ...page, slug: 'not-blog', type: 'section', datePublished: '2026-01-01' },
      ];

      expect(recentBlogPosts(posts).map(({ slug }) => slug))
        .toEqual(['new', 'original', 'middle', 'old']);
      expect(recentBlogPosts([page])).toEqual([page]);
      expect(recentBlogPosts([])).toEqual([]);
    });
  });
});
