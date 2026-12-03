import './Home.css';
import {
  // CardFeatured,
  CardGlance,
  Container,
  IconArrowRight,
  IconContentWarning,
  IconSearch,
  Typography,
} from '@globalise/design';
import {
  getRouteApi,
  // toContentHref,
  toHref,
} from '@globalise/router';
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
    // recentPosts,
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
          <ArchiveSearchLink/>
        </Container>
        <HomeHeroCards featuredPages={featuredPages} />
        <Container className="home-content">
          <div className="explanation">{renderHtmlTree(content.body)}</div>
          <ArchiveSearchLink/>
          {content.warning && (
            <aside className="warning" aria-labelledby="home-warning-title">
              <IconContentWarning aria-hidden="true"/>
              <div>
                <h2 id="home-warning-title">{content.warning.title}</h2>
                {renderHtmlTree(content.warning.body)}
                {content.warning.more && (
                  <Link className="more-link" href={content.warning.more.href}>
                    {content.warning.more.title}
                    <IconArrowRight aria-hidden="true"/>
                  </Link>
                )}
              </div>
            </aside>
          )}
        </Container>
        {/*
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
        */}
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
                  cta={landingPageContent.cards.sectionAction}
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


function ArchiveSearchLink() {
  return (
    <Link
      href={`${toHref({ to: '/search' })}#archive-search`}
      className="home-search"
    >
      <IconSearch aria-hidden="true"/>
      <span>{landingPageContent.hero.searchLabel}</span>
      <IconArrowRight aria-hidden="true"/>
    </Link>
  );
}

/*
const blogCardColors = [
  'var(--color-brand-turquoise)',
  'var(--color-brand-vermilion)',
  'var(--color-brand-parchment)',
  'var(--color-brand-mint)',
];
*/

const sectionCardColors = [
  'parchment',
  'turquoise',
  'vermilion',
  'mint',
] as const;
