import { contentStructuredData } from './contentStructuredData.ts';
import { handle } from '@globalise/common/uri';
import type { PageMetadata, RouterSetup } from '@globalise/router';

export const pageMetadata: RouterSetup['pageMetadata'] = {
  '/search': {
    title: 'Search the VOC archives · Globalise',
    description: 'Search the VOC archives for words, people, places and ships with Globalise.',
  },
  '/catalog/': {
    title: 'Catalogue · Globalise',
    description: 'Browse the Globalise catalogue to explore people, places and other entities connected to the VOC archives.',
  },
  '/thesaurus': {
    title: 'Thesaurus · Globalise',
    description: 'Explore the concepts and vocabularies used to describe the VOC archives in Globalise.',
  },
  '/map': {
    title: 'Map · Globalise',
    description: 'Explore places on the Globalise map.',
  },
  '/content/': {
    title: 'Learn and explore · Globalise',
    description: 'Explore Globalise research guides, project information and resources for working with the VOC archives.',
  },
  '/content/blog': {
    title: 'Blog · Globalise',
    description: 'Read news, research stories and project updates from Globalise.',
  },
  '/content/$slug': contentPageMetadata,
  [`/${handle}/inventory:{$}`]: {
    title: 'Archive viewer · Globalise',
    description: 'Read digitised VOC archive scans and transcriptions with Globalise.',
  },
  [`/${handle}/$`]: {
    title: 'Explore the archives · Globalise',
    description: 'Explore people, places and other entities connected to the VOC archives in Globalise.',
  },
};

export function contentPageMetadata(loaderData: unknown): PageMetadata {
  const fallback = { title: 'Globalise' };
  if (!loaderData || typeof loaderData !== 'object' || !('page' in loaderData)) {
    return fallback;
  }
  const { page } = loaderData;
  if (!page || typeof page !== 'object' || !('meta' in page)) {
    return fallback;
  }
  const { meta } = page;
  if (!meta || typeof meta !== 'object' || !('title' in meta) || typeof meta.title !== 'string') {
    return fallback;
  }
  const title = meta.title.replaceAll('GLOBALISE', 'Globalise');
  const description = 'summary' in meta && typeof meta.summary === 'string'
    ? meta.summary.replaceAll('GLOBALISE', 'Globalise') : undefined;
  const structuredData = contentStructuredData({ ...meta, title, summary: description });
  return {
    title: `${title} · Globalise`,
    description,
    type: structuredData['@type'] === 'WebPage' ? 'website' : 'article',
    ...('hero' in meta ? heroImage(meta.hero, title) : {}),
    structuredData,
  };
}

function heroImage(hero: unknown, title: string): Pick<PageMetadata, 'image'> {
  if (!hero || typeof hero !== 'object' || !('src' in hero) || typeof hero.src !== 'string' || !hero.src.trim()) {
    return {};
  }
  return {
    image: {
      src: hero.src,
      alt: 'alt' in hero && typeof hero.alt === 'string' && hero.alt.trim() ? hero.alt.replaceAll('GLOBALISE', 'Globalise') : title,
    },
  };
}
