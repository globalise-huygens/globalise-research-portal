import { Link } from 'react-aria-components';
import { getRouteApi, toContentHref, toHref } from '@globalise/router';
import { CardFeatured, Container, IconArrowRight, IconSearch, Typography } from '@globalise/design';
import type { PageMeta } from '@globalise/content';
import type { BlogPostMeta } from './blogPost.ts';
import { HomeHeroCards } from './HomeHeroCards';
import { landingPageContent } from './landingPageContent';
import './Home.css';

const route = getRouteApi('/');

export function Home() {
  const { featuredPages, recentPosts }: {
    featuredPages: PageMeta[];
    recentPosts: BlogPostMeta[];
  } = route.useLoaderData();

  return (
    <div className="home-page">
      <main id="main-content" className="home-main">
        <Container className="home-hero">
          <Typography variant="display" className="home-title">
            {landingPageContent.hero.titleLines[0]}<br />{landingPageContent.hero.titleLines[1]}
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
          <section className="home-recent-posts" aria-labelledby="home-recent-posts-title">
            <h2 id="home-recent-posts-title">From the blog</h2>
            <CardFeatured
              items={recentPosts.map(({ slug, title, hero }, index) => ({
                color: blogCardColors[index],
                label: 'Blog post',
                title,
                cta: 'Read post',
                href: toContentHref(slug),
                ...(hero && {
                  image: <img className="home-recent-post-image" src={hero.src} alt="" />,
                  darkBackground: true,
                }),
              }))}
            />
          </section>
        )}
        <HomeHeroCards featuredPages={featuredPages} />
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
