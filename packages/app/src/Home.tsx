import './Home.css';
import {
  CardFeatured,
  CardGlance,
  Container,
  IconArrowRight,
  IconSearch,
  Typography,
} from '@globalise/design';
import { getRouteApi, toContentHref, toHref } from '@globalise/router';
import { Link } from 'react-aria-components';
import type { HomeLoaderData } from './routeLoaders.ts';
import { getHomeContent } from './homeContent.ts';
import { renderHtmlTree } from './renderHtmlTree.ts';
import { HomeHeroCards } from './HomeHeroCards';
import { landingPageContent } from './landingPageContent';
import { isResearchGuide } from './researchGuide.ts';

const route = getRouteApi('/');

export function Home() {
  const {
    home,
    pages,
    recentPosts,
  }: HomeLoaderData = route.useLoaderData();
  const content = getHomeContent(home);
  const featuredPages = pages.filter((page) => {
    if (isResearchGuide(page)) {
      return true;
    }
    return page.featured
      && (page.status === 'approved' || page.status === 'published');
  });

  return (
    <div className="home-page">
      <main id="main-content" className="home-main">
        <Container className="home-hero">
          <Typography variant="display" className="home-title">
            {content.title}
          </Typography>
          <Typography variant="lead" as="div" className="home-introduction">
            {renderHtmlTree(content.hero)}
          </Typography>
          <Link
            href={`${toHref({ to: '/search' })}#archive-search`}
            className="home-search"
          >
            <IconSearch aria-hidden="true" />
            <span>{landingPageContent.hero.searchLabel}</span>
            <IconArrowRight aria-hidden="true" />
          </Link>
        </Container>
        <Container className="home-content" size="narrow">
          {renderHtmlTree(content.body)}
          {content.warning.children.length > 0 && (
            <aside className="warning">
              {renderHtmlTree(content.warning)}
            </aside>
          )}
        </Container>
        {recentPosts.length > 0 && (
          <section
            className="home-recent-posts"
            aria-labelledby="home-recent-posts-title"
          >
            <h2 id="home-recent-posts-title">From the blog</h2>
            <CardFeatured
              items={recentPosts.map(({ slug, title, hero }, index) => ({
                color: blogCardColors[index],
                label: 'Blog post',
                title,
                cta: 'Read post',
                href: toContentHref(slug),
                ...(hero && {
                  image: (
                    <img
                      className="home-recent-post-image"
                      src={hero.src}
                      alt=""
                    />
                  ),
                  darkBackground: true,
                }),
              }))}
            />
          </section>
        )}
        <HomeHeroCards featuredPages={featuredPages} />
        <section
          className="home-sections"
          aria-labelledby="home-sections-title"
        >
          <h2 id="home-sections-title">{content.sectionsTitle}</h2>
          <ul>
            {content.tiles.map((tile, index) => (
              <li key={tile.href}>
                <CardGlance
                  heading={
                    <Link className="tile-link" href={tile.href}>
                      {tile.title}
                    </Link>
                  }
                  subtitle=""
                  description={renderHtmlTree(tile.description)}
                  color={sectionCardColors[index % sectionCardColors.length]}
                />
              </li>
            ))}
          </ul>
          {renderHtmlTree(content.sectionNotes)}
        </section>
      </main>
    </div>
  );
}

const blogCardColors = [
  'var(--color-brand-turquoise)',
  'var(--color-brand-vermilion)',
  'var(--color-brand-parchment)',
  'var(--color-brand-mint)',
];

const sectionCardColors = [
  'parchment',
  'turquoise',
  'vermilion',
  'mint',
] as const;
