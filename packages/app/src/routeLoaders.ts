import type { ContentPage, PageMeta } from '@globalise/content';
import {
  getContentIndexServer,
  getContentPageServer,
} from '@globalise/content/serve';
import { isBlogPost, recentBlogPosts, sortBlogPosts } from './blogPost.ts';
import type { BlogPostMeta } from './blogPost.ts';
import type { RouteLoaders } from '@globalise/router';

export type ContentPageLoaderData = {
  page: ContentPage;
  relatedPosts: BlogPostMeta[];
};

export const routeLoaders: RouteLoaders = {
  '/': async () => {
    const pages = await getContentIndexServer();
    return {
      featuredPages: pages.filter((page) =>
        page.featured &&
        (page.status === 'approved' || page.status === 'published'),
      ),
      recentPosts: recentBlogPosts(pages),
    };
  },
  '/content/blog': async () => {
    const pages = await getContentIndexServer();
    return sortBlogPosts(pages.filter(isBlogPost));
  },
  '/content/': () => getContentIndexServer(),
  '/content/$slug': async ({ params }): Promise<ContentPageLoaderData> => {
    const page = await getContentPageServer({ data: params.slug });
    const relatedPosts = await getRelatedBlogPosts(page.meta);
    return { page, relatedPosts };
  },
};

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
