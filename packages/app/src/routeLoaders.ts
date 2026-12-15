import { fetchJson, getJsonUrl } from '@globalise/common';
import { handle } from '@globalise/common/uri';
import type { ContentIndex, ContentPage, PageMeta } from '@globalise/content';
import {
  getContentIndexServer,
  getContentPageServer,
} from '@globalise/content/serve';
import { isBlogPost, recentBlogPosts, sortBlogPosts } from './blogPost.ts';
import type { BlogPostMeta } from './blogPost.ts';
import { getRecordPageTitle } from '@globalise/object-card';
import type { RouteLoaders } from '@globalise/router';
import { isResearchGuide } from './researchGuide.ts';
import { redirect } from '@tanstack/react-router';

export type ContentPageLoaderData = {
  page: ContentPage;
  relatedPosts: BlogPostMeta[];
  guides: PageMeta[];
};

export type HomeLoaderData = {
  home: ContentPage;
  pages: ContentIndex;
  recentPosts: BlogPostMeta[];
};

export const routeLoaders: RouteLoaders = {
  '/': async (): Promise<HomeLoaderData> => {
    const pages = await getContentIndexServer();
    const homeMeta = pages.find((page) => page.path === 'pages/home.md');
    if (!homeMeta) {
      throw new Error('The landing page content is unavailable.');
    }
    const home = await getContentPageServer({ data: homeMeta.slug });
    return {
      home,
      pages,
      recentPosts: recentBlogPosts(pages),
    };
  },
  '/content/blog': async () => {
    const pages = await getContentIndexServer();
    return sortBlogPosts(pages.filter(isBlogPost));
  },
  '/content/': () => getContentIndexServer(),
  '/content/$slug': async ({ params }): Promise<ContentPageLoaderData> => {
    if (params.slug === 'research-guides') {
      redirect({
        to: '/content/$slug',
        params: { slug: 'explore' },
        hash: 'research-guides',
        throw: true,
      });
    }
    const page = await getContentPageServer({ data: params.slug });
    const relatedPosts = await getRelatedBlogPosts(page.meta);
    const guides = page.meta.path === 'pages/explore/index.md'
      ? (await getContentIndexServer()).filter(isResearchGuide)
      : [];
    return { page, relatedPosts, guides };
  },

  [`/${handle}/$`]: ({ params }) => 
    /**
     * Name record in page title on the server,
     * for crawlers, bots and link previews that do not run js
     */
    fetchRecordPageTitle(params.uri)
  ,
};

async function fetchRecordPageTitle(uri: string): Promise<string> {
  try {
    const record = await fetchJson<unknown>(getJsonUrl(uri));
    return getRecordPageTitle(uri, record);
  } catch (error) {
    console.error(`Record ${uri} unavailable for page title:`, error);
    return getRecordPageTitle(uri);
  }
}

async function getRelatedBlogPosts(meta: PageMeta): Promise<BlogPostMeta[]> {
  if (!isBlogPost(meta)) {
    return [];
  }

  // The archive landing page is the parent recorded on archived posts.
  const relatedSlugs = meta.related?.filter((slug) => slug !== 'archive');
  if (!relatedSlugs?.length) {
    return [];
  }

  const pages = await getContentIndexServer();
  const requestedSlugs = new Set(relatedSlugs);
  const postsBySlug = new Map<string, BlogPostMeta>();
  for (const page of pages) {
    if (requestedSlugs.has(page.slug) && isBlogPost(page)) {
      postsBySlug.set(page.slug, page);
    }
  }

  const relatedPosts: BlogPostMeta[] = [];
  for (const slug of relatedSlugs) {
    const post = postsBySlug.get(slug);
    if (post) {
      relatedPosts.push(post);
    }
  }
  return relatedPosts;
}
