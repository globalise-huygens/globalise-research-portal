import './SiteFooter.css';
import { toContentHref, toHref } from '@globalise/router';
import { useQuery } from '@tanstack/react-query';
import { contentIndexOptions } from './contentIndexOptions.ts';
import { Link } from 'react-aria-components';
import { Container } from '@globalise/design';
import { landingPageContent } from './landingPageContent';
import { siteMap } from './siteMap';
import type { PageMeta } from '@globalise/content';

type SiteMapPage = {
  readonly title?: string;
  readonly source?: string;
  readonly to?: '/content/blog';
  readonly pages?: readonly SiteMapPage[];
};

export function SiteFooter({ compact = false }: { compact?: boolean }) {
  const { data: contentIndex = [] } = useQuery(contentIndexOptions);
  const pagesBySource = new Map(contentIndex.map((page) => [page.path, page]));
  const footer = landingPageContent.footer;

  return (
    <footer className="site-footer" data-compact={compact || undefined} aria-label={footer.label}>
      <Container>
        {!compact && <div className="footer-groups">
          {siteMap.sections.filter((section) => section.title !== 'Explore').map((section) => (
            <section key={section.title}>
              <h2>
                <FooterLink
                  entry={section}
                  pagesBySource={pagesBySource}
                />
              </h2>
              <ul>
                {footerPages(section.title === 'Learn & get started'
                  ? [...(siteMap.sections.find((group) => group.title === 'Explore')?.pages ?? []), ...section.pages]
                  : section.pages).map((entry) => (
                  <li key={entry.title}>
                    <FooterLink entry={entry} pagesBySource={pagesBySource}/>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>}
        <div className="footer-bottom">
          <span>{footer.copyright}</span>
          <ul aria-label={footer.informationLabel}>
            {siteMap.footer.map((page) => (
              <li key={page.title}>
                <FooterLink entry={page} pagesBySource={pagesBySource}/>
              </li>
            ))}
          </ul>
          <span>v{__APP_VERSION__}</span>
        </div>
      </Container>
    </footer>
  );
}

function footerPages(pages: readonly SiteMapPage[]): SiteMapPage[] {
  return pages.flatMap((page) => {
    const children = footerPages(page.pages ?? []);
    if (!page.title) {
      return children;
    }
    return [page, ...children.filter((child) => child.to)];
  });
}

function FooterLink({ entry, pagesBySource }: {
  entry: SiteMapPage;
  pagesBySource: ReadonlyMap<string, PageMeta>;
}) {
  const page = entry.source ? pagesBySource.get(entry.source) : undefined;
  let href: string | undefined;
  if (entry.to) {
    href = toHref({ to: entry.to });
  } else if (page) {
    href = toContentHref(page.slug);
  }
  return href ? <Link href={href}>{entry.title}</Link> : <>{entry.title}</>;
}
