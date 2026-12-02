import { Link } from 'react-aria-components';
import { getRouteApi, toContentHref, toHref } from '@globalise/router';
import { CardGlance, Container, IconArrowRight, IconSearch, Typography } from '@globalise/design';
import type { ContentIndex } from '@globalise/content';
import { HomeHeroCards } from './HomeHeroCards';
import { landingPageContent } from './landingPageContent';
import './Home.css';

const route = getRouteApi('/');

export function Home() {
  const pages: ContentIndex = route.useLoaderData();
  const featuredPages = pages.filter((page) =>
    page.featured &&
    (page.status === 'approved' || page.status === 'published'),
  );
  const pagesBySource = new Map(pages.map((page) => [page.path, page]));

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
        <HomeHeroCards featuredPages={featuredPages} />
        <section className="home-sections" aria-labelledby="home-sections-title">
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
                    {...(page ? { href: toContentHref(page.slug), cta: 'Explore section' } : {})}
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
