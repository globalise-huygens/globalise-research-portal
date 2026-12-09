import { ContentSearchIcon } from './ContentSearchIcon.tsx';
import {
  LogoNavbar,
  Navbar,
  NavLink,
  NavLinks,
  Tooltip,
} from '@globalise/design';
import {
  toHref,
  toContentHref,
} from '@globalise/router';
import { useQuery } from '@tanstack/react-query';
import { contentIndexOptions } from './contentIndexOptions.ts';
import '@globalise/design/styles.css';
import './SiteNavbar.css';

export function SiteNavbar() {
  const { data: pages = [] } = useQuery(contentIndexOptions);
  const sections = [
    { path: 'pages/learn-get-started/index.md', label: 'Learn & get started', short: 'Learn' },
    { path: 'pages/research-responsibly/index.md', label: 'Research responsibly', short: 'Research responsibly' },
    { path: 'pages/about/index.md', label: 'About Globalise', short: 'About' },
  ];
  return (
    <header className="site-header">
      <Navbar
        aria-label="Primary navigation"
        logo={
          <NavLink
            href={toHref({ to: '/' })}
            aria-label="Globalise home"
            className="site-navbar__home"
          >
            <LogoNavbar className="site-navbar__logo"/>
          </NavLink>
        }
      >
        <NavLinks className="site-navbar__links">
          <NavLink href={toHref({ to: '/search' })}>Search</NavLink>
          <NavLink href={toHref({ to: '/catalog' })}>Catalogue</NavLink>
          <NavLink href={toHref({ to: '/thesaurus' })}>Thesaurus</NavLink>
          <span className="site-navbar__divider" aria-hidden="true" />
          {sections.map((section) => {
            const page = pages.find((page) => page.path === section.path);
            return <NavLink key={section.path} href={page ? toContentHref(page.slug) : undefined}>
              <span className="site-navbar__full-label">{section.label}</span>
              <span className="site-navbar__short-label">{section.short}</span>
            </NavLink>;
          })}
          <Tooltip label="Search this website">
            <NavLink
              className="content-search-link"
              href={toHref({ to: '/content' })}
              aria-label="Search this website"
            >
              <ContentSearchIcon/>
            </NavLink>
          </Tooltip>
        </NavLinks>
      </Navbar>
    </header>
  );
}
