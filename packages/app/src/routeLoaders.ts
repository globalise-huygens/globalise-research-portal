import type { ContentPage, PageMeta } from '@globalise/content';
import {
  getContentIndexServer,
  getContentPageServer,
} from '@globalise/content/serve';
import { blogPostDate, isBlogPost } from './blogPost.ts';
import type { BlogPostMeta } from './blogPost.ts';
import type { RouteLoaders } from '@globalise/router';
import { isResearchGuide } from './researchGuide.ts';
import { redirect } from '@tanstack/react-router';

export type ContentPageLoaderData = {
  page: ContentPage;
  relatedPosts: BlogPostMeta[];
  guides: PageMeta[];
};

export const routeLoaders: RouteLoaders = {
  '/': async () => {
    const pages = await getContentIndexServer();
    return pages.filter((page) => {
      if (isResearchGuide(page)) {
        return true;
      }
      return page.featured
        && (page.status === 'approved' || page.status === 'published');
    });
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
};

function sortBlogPosts(pages: BlogPostMeta[]): BlogPostMeta[] {
  return pages.sort((a, b) =>
    (blogPostDate(b) ?? '').localeCompare(blogPostDate(a) ?? ''),
  );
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
