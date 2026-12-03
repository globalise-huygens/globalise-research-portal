import { toContentHref } from '@globalise/router';
import { IconArrowTopRight } from '@globalise/design';
import { Link } from 'react-aria-components';
import type { PageMeta } from '@globalise/content';
import './ContentCards.css';

export function ContentCards({
  pages,
  label = 'Blog post',
  action = 'Read post',
  showAuthors = false,
  heading: Heading = 'h2',
}: {
  pages: PageMeta[];
  label?: string;
  action?: string;
  showAuthors?: boolean;
  heading?: 'h2' | 'h3';
}) {
  return (
    <ul className="content-cards">
      {pages.map(({ slug, title, hero, authors }) => (
        <li key={slug}>
          <Link href={toContentHref(slug)}>
            {hero && <img src={hero.src} alt="" loading="lazy"/>}
            <div className="details">
              <span className="label">{label}</span>
              <Heading>{title}</Heading>
              {showAuthors && authors.length > 0 && (
                <p className="authors">{authors.join(', ')}</p>
              )}
              <span className="action" aria-hidden="true">
                {action} <IconArrowTopRight width="16" height="16"/>
              </span>
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}
