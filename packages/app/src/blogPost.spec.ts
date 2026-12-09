import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ContentPage, PageMeta } from '@globalise/content';
import type { Root } from 'hast';
import {
  getContentIndexServer,
  getContentPageServer,
} from '@globalise/content/serve';
import { isBlogPost, recentBlogPosts } from './blogPost.ts';
import type { BlogPostMeta } from './blogPost.ts';
import { getHomeContent } from './homeContent.ts';
import { GuideOverview } from './GuideOverview.tsx';
import { homeResearchGuides } from './researchGuide.ts';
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

describe(getHomeContent.name, () => {
  it.each(['Content warning.', 'Content warning'])(
    'renders the warning heading without a period for %s',
    (label) => {
      const home: ContentPage = {
        meta: page,
        tree: {
          type: 'root',
          children: [
            { type: 'element', tagName: 'p', properties: {}, children: [{ type: 'text', value: 'Introduction' }] },
            { type: 'element', tagName: 'p', properties: {}, children: [
              { type: 'element', tagName: 'strong', properties: {}, children: [{ type: 'text', value: label }] },
              { type: 'text', value: ' Warning text.' },
              { type: 'element', tagName: 'a', properties: { href: '/context' }, children: [{ type: 'text', value: 'Read more' }] },
            ] },
          ],
        },
      };

      const content = getHomeContent(home);
      expect(content.warning?.title).toBe('Content warning');
      expect(content.warning?.more).toEqual({ title: 'Read more', href: '/context' });
      expect(content.warning?.body.children).toEqual([
        { type: 'element', tagName: 'p', properties: {}, children: [
          { type: 'text', value: ' Warning text.' },
        ] },
      ]);
      expect(content.body.children).toHaveLength(0);
    },
  );
});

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

  describe(homeResearchGuides.name, () => {
    const guide: PageMeta = {
      ...page,
      type: 'page',
      path: 'pages/explore/research-guides/guide.md',
    };

    it('prioritizes featured guides and fills remaining slots in index order', () => {
      const guides = [
        { ...guide, slug: 'first' },
        { ...guide, slug: 'second' },
        { ...guide, slug: 'third' },
        { ...guide, slug: 'fourth' },
        { ...guide, slug: 'featured', featured: true },
        { ...guide, slug: 'planned', featured: true, status: 'planned' },
        { ...guide, slug: 'index', featured: true, type: 'guide-index' },
        { ...page, slug: 'post', featured: true },
      ];

      expect(homeResearchGuides(guides).map(({ slug }) => slug))
        .toEqual(['featured', 'first', 'second', 'third']);
      expect(homeResearchGuides([guide])).toEqual([guide]);
      expect(homeResearchGuides([])).toEqual([]);
    });

    it('keeps every featured guide when more than four are featured', () => {
      const guides = Array.from({ length: 5 }, (_, index) => ({
        ...guide,
        slug: `featured-${index}`,
        featured: true,
      }));

      expect(homeResearchGuides([guide, ...guides])).toEqual(guides);
    });

    it('puts the first selected guide with an image first', () => {
      const guides = [
        { ...guide, slug: 'featured', featured: true },
        {
          ...guide,
          slug: 'image',
          hero: { src: 'https://example.com/image.jpg' },
        },
        {
          ...guide,
          slug: 'other-image',
          featured: true,
          hero: { src: 'https://example.com/other.jpg' },
        },
      ];

      expect(homeResearchGuides(guides).map(({ slug }) => slug))
        .toEqual(['other-image', 'featured', 'image']);
    });

    it('does not select an image outside the selected guides', () => {
      const guides = Array.from({ length: 5 }, (_, index) => ({
        ...guide,
        slug: `guide-${index}`,
        ...(index === 4 && { hero: { src: 'https://example.com/image.jpg' } }),
      }));

      expect(homeResearchGuides(guides).map(({ slug }) => slug))
        .toEqual(['guide-0', 'guide-1', 'guide-2', 'guide-3']);
    });

    it('can open an image-backed fallback guide first', () => {
      const guides = [
        { ...guide, slug: 'featured', featured: true },
        {
          ...guide,
          slug: 'image',
          hero: { src: 'https://example.com/image.jpg' },
        },
      ];

      expect(homeResearchGuides(guides).map(({ slug }) => slug))
        .toEqual(['image', 'featured']);
    });

    it('includes guides from the previous content layout but not indexes', () => {
      const theme = {
        ...guide, type: 'theme', path: 'pages/explore/themes/mauritius.md',
      };
      const collection = {
        ...guide,
        type: 'collection',
        path: 'pages/explore/collections/voyages.md',
      };
      const index = {
        ...guide, type: 'theme-index', path: 'pages/explore/themes/README.md',
      };

      expect(homeResearchGuides([theme, collection, index]))
        .toEqual([theme, collection]);
    });
  });

  describe('home route loader', () => {
    it('returns home content, the complete index and recent blog posts', async () => {
      const section: PageMeta = {
        ...page,
        type: 'section',
        slug: 'research',
        path: 'pages/research.md',
      };
      const home: ContentPage = {
        meta: {
          ...section,
          type: 'landing',
          slug: 'home',
          path: 'pages/home.md',
        },
        tree: { type: 'root', children: [] },
      };
      const pages = [section, page, home.meta];
      vi.mocked(getContentIndexServer).mockResolvedValueOnce(pages);
      vi.mocked(getContentPageServer).mockResolvedValueOnce(home);
      const loader = routeLoaders['/'];
      expect(loader).toBeDefined();

      expect(await loader!({ params: {} })).toEqual({
        home,
        pages,
        recentPosts: [page],
      });
      expect(getContentPageServer).toHaveBeenCalledWith({ data: 'home' });
    });
  });

  describe('research guide route loader', () => {
    const index: ContentPage = {
      meta: {
        ...page,
        type: 'guide-index',
        slug: 'research-guides',
        path: 'pages/explore/research-guides/index.md',
      },
      tree: { type: 'root', children: [] },
    };

    it('loads the guide index with the available research guides', async () => {
      const guide = {
        ...page,
        type: 'theme',
        slug: 'guide',
        path: 'pages/explore/research-guides/guide.md',
      };
      vi.mocked(getContentPageServer).mockResolvedValueOnce(index);
      vi.mocked(getContentIndexServer)
        .mockResolvedValueOnce([index.meta, guide, page]);

      const loader = routeLoaders['/content/$slug']!;
      expect(await loader({ params: { slug: 'research-guides' } })).toEqual({
        page: index,
        relatedPosts: [],
        guides: [guide],
      });
    });

    it('loads the guide index for the former explore page', async () => {
      vi.mocked(getContentPageServer).mockResolvedValueOnce(index);
      vi.mocked(getContentIndexServer).mockResolvedValueOnce([index.meta]);
      const loader = routeLoaders['/content/$slug']!;
      expect(await loader({ params: { slug: 'explore' } }))
        .toEqual({ page: index, relatedPosts: [], guides: [] });
      expect(getContentPageServer).toHaveBeenLastCalledWith({
        data: 'research-guides',
      });
    });
  });

  describe(GuideOverview.name, () => {
    it('preserves guide lists that cannot be matched to the index', () => {
      const tree: Root = {
        type: 'root',
        children: [{
          type: 'element',
          tagName: 'ul',
          properties: {},
          children: [{
            type: 'element',
            tagName: 'li',
            properties: {},
            children: [{
              type: 'element',
              tagName: 'a',
              properties: { href: '/content/missing-guide' },
              children: [{ type: 'text', value: 'Missing guide' }],
            }],
          }],
        }],
      };

      const markup = renderToStaticMarkup(createElement(GuideOverview, {
        tree,
        guides: [],
      }));
      expect(markup).toContain('href="/content/missing-guide"');
      expect(markup).toContain('Missing guide');
    });

    it('renders grouped guide cards and keeps related guide links', () => {
      const guide = {
        ...page,
        title: 'Theme',
        slug: 'theme',
        type: 'theme',
        path: 'pages/explore/research-guides/theme.md',
      };
      const collection = {
        ...guide,
        title: 'Collection',
        slug: 'collection',
        type: 'collection',
      };
      const tree: Root = {
        type: 'root',
        children: [
          { type: 'element', tagName: 'h3', properties: {}, children: [
            { type: 'text', value: 'Themes' },
          ] },
          { type: 'element', tagName: 'ul', properties: {}, children: [
            { type: 'element', tagName: 'li', properties: {}, children: [
              { type: 'element', tagName: 'a', properties: {
                href: '/content/theme',
              }, children: [{ type: 'text', value: 'Theme' }] },
              { type: 'text', value: '; see also ' },
              { type: 'element', tagName: 'a', properties: {
                href: '/content/collection',
              }, children: [{ type: 'text', value: 'Collection' }] },
            ] },
          ] },
          { type: 'element', tagName: 'h3', properties: {}, children: [
            { type: 'text', value: 'Collections' },
          ] },
          { type: 'element', tagName: 'ul', properties: {}, children: [
            { type: 'element', tagName: 'li', properties: {}, children: [
              { type: 'element', tagName: 'a', properties: {
                href: '/content/collection',
              }, children: [{ type: 'text', value: 'Collection' }] },
            ] },
          ] },
        ],
      };

      const markup = renderToStaticMarkup(createElement(GuideOverview, {
        tree,
        guides: [guide, collection],
      }));
      expect(markup.match(/class="content-cards"/g)).toHaveLength(2);
      expect(markup).toContain('Themes');
      expect(markup).toContain('Collections');
      expect(markup).toContain('see also');
      expect(markup).toContain('href="/content/collection"');
    });

    it('hides contributor templates without hiding following sections', () => {
      const tree: Root = {
        type: 'root',
        children: [
          { type: 'element', tagName: 'h2', properties: {}, children: [
            { type: 'text', value: 'Contributor templates' },
          ] },
          { type: 'element', tagName: 'p', properties: {}, children: [
            { type: 'text', value: 'Template instructions' },
          ] },
          { type: 'element', tagName: 'h3', properties: {}, children: [
            { type: 'text', value: 'Template details' },
          ] },
          { type: 'element', tagName: 'h2', properties: {}, children: [
            { type: 'text', value: 'Further information' },
          ] },
        ],
      };

      const markup = renderToStaticMarkup(createElement(GuideOverview, {
        tree,
        guides: [],
      }));
      expect(markup).not.toContain('Contributor templates');
      expect(markup).not.toContain('Template instructions');
      expect(markup).not.toContain('Template details');
      expect(markup).toContain('Further information');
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
