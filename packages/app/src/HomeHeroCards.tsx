import { CardHero } from '@globalise/design';
import { toContentHref } from '@globalise/router';
import type { PageMeta } from '@globalise/content';
import { landingPageContent } from './landingPageContent';
import { isResearchGuide } from './researchGuide.ts';
import './HomeHeroCards.css';

export function HomeHeroCards({
  featuredPages,
}: {
  featuredPages: PageMeta[];
}) {
  if (!featuredPages.length) {
    return null;
  }
  const { featuredLabel, researchGuideLabel } = landingPageContent.cards;

  return (
    <div className="home-hero-cards">
      <ul>
        {featuredPages.map((page) => (
          <li key={page.slug}>
            <CardHero
              label={isResearchGuide(page) ? researchGuideLabel : featuredLabel}
              title={page.title}
              href={toContentHref(page.slug)}
            >
              {page.hero
                ? <img src={page.hero.src} alt="" loading="lazy"/>
                : <div className="card-cover" aria-hidden="true"/>}
            </CardHero>
          </li>
        ))}
      </ul>
    </div>
  );
}
