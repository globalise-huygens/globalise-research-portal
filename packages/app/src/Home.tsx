import './Home.css';
import type { ContentIndex } from '@globalise/content';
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
import type { BlogPostMeta } from './blogPost.ts';
import { HomeHeroCards } from './HomeHeroCards';
import { landingPageContent } from './landingPageContent';
import { isResearchGuide } from './researchGuide.ts';

const route = getRouteApi('/');

export function Home() {
  const {
    pages,
    recentPosts,
  }: {
    pages: ContentIndex;
    recentPosts: BlogPostMeta[];
  } = route.useLoaderData();
  const featuredPages = pages.filter((page) => {
    if (isResearchGuide(page)) {
      return true;
    }
    return page.featured
      && (page.status === 'approved' || page.status === 'published');
  });
  const pagesBySource = new Map(pages.map((page) => [page.path, page]));

  return (
    <div className="home-page">
      <main id="main-content" className="home-main">
        <Container className="home-hero">
          <Typography variant="display" className="home-title">
            {landingPageContent.hero.titleLines[0]}
            <br />
            {landingPageContent.hero.titleLines[1]}
          </Typography>
          <Typography variant="lead" className="home-introduction">
            {landingPageContent.hero.introduction}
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
          <h2 id="home-sections-title">{landingPageContent.sections.title}</h2>
          <ul>
            {landingPageContent.sections.cards.map((card) => {
              const page = pagesBySource.get(card.source);
              return (
                <li key={card.source}>
                  <CardGlance
                    heading={page?.title ?? card.heading}
                    subtitle={card.subtitle}
                    description={page?.summary ?? card.description}
                    color={card.color}
                    {...(page
                      ? {
                        href: toContentHref(page.slug),
                        cta: 'Explore section',
                      }
                      : {})}
                  />
                </li>
              );
            })}
          </ul>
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
