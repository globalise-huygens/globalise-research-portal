import { CardHero } from '@globalise/design';
import { toContentHref } from '@globalise/router';
import type { PageMeta } from '@globalise/content';
import { landingPageContent } from './landingPageContent';
import './HomeHeroCards.css';

export function HomeHeroCards({
  featuredPages,
}: {
  featuredPages: PageMeta[];
}) {
  if (!featuredPages.length) {
    return null;
  }
  const { featuredLabel } = landingPageContent.cards;

  return (
    <div className="home-hero-cards">
      <ul>
        {featuredPages.map(({ slug, title, hero }) => (
          <li key={slug}>
            <CardHero
              label={featuredLabel}
              title={title}
              href={toContentHref(slug)}
            >
              {hero
                ? <img src={hero.src} alt="" loading="lazy"/>
                : <div className="card-cover" aria-hidden="true"/>}
            </CardHero>
          </li>
        ))}
      </ul>
    </div>
  );
}
