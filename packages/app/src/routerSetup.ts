import type { RouterSetup } from '@globalise/router';
import { NotFoundPage, RouteErrorPage } from './FallbackPage.tsx';
import { landingPageContent } from './landingPageContent.ts';
import { routeComponents } from './routeComponents.ts';
import { pageMetadata } from './pageMetadata.ts';
import { routeLoaders } from './routeLoaders.ts';

export const routerSetup: RouterSetup = {
  components: routeComponents,
  loaders: routeLoaders,
  fallbacks: { notFound: NotFoundPage, error: RouteErrorPage },
  homeMetadata: {
    ...landingPageContent.metadata,
    structuredData: {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'Globalise',
      description: landingPageContent.metadata.description,
    },
  },
  pageMetadata,
  shareImage: {
    src: '/og/globalise.png',
    alt: 'Globalise — Discover the VOC archives, alongside a handwritten archival page.',
    width: 1200,
    height: 630,
    type: 'image/png',
  },
};
