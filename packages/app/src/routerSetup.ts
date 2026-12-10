import designStyles from '@globalise/design/styles.css?url';
import layoutStyles from './index.css?url';
import navbarStyles from './SiteNavbar.css?url';
import footerStyles from './SiteFooter.css?url';
import cardStyles from './ObjectCardPage.css?url';
import homeStyles from './Home.css?url';
import type { RouterSetup } from '@globalise/router';
import { NotFoundPage, RouteErrorPage } from './FallbackPage.tsx';
import { landingPageContent } from './landingPageContent.ts';
import { routeComponents } from './routeComponents.ts';
import { pageMetadata } from './pageMetadata.ts';
import { routeLoaders } from './routeLoaders.ts';

export const routerSetup: RouterSetup = {
  components: routeComponents,
  loaders: routeLoaders,
  stylesheets: {
    __root__: [designStyles, layoutStyles, navbarStyles, footerStyles, cardStyles],
    '/': [homeStyles],
  },
  fallbacks: { notFound: NotFoundPage, error: RouteErrorPage },
  homeMetadata: landingPageContent.metadata,
  pageMetadata,
  shareImage: {
    src: '/og/globalise.png',
    alt: 'Globalise — Discover the VOC archives, alongside a handwritten archival page.',
    width: 1200,
    height: 630,
    type: 'image/png',
  },
};
