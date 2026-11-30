import { ContentSearchIcon } from './ContentSearchIcon.tsx';
import { useLocation } from '@tanstack/react-router';
import {
  LogoNavbar,
  Navbar,
  NavLink,
  NavLinks,
} from '@globalise/design';
import {
  defaultInventory,
  toHref,
  toViewerHref,
} from '@globalise/router';
import '@globalise/design/styles.css';
import './SiteNavbar.css';

export function SiteNavbar() {
  const isContentPage = useLocation({
    select: ({ pathname }) =>
      pathname === '/content' || pathname.startsWith('/content/'),
  });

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
          <NavLink href={toViewerHref(defaultInventory, {})}>Manifest Viewer</NavLink>
          <NavLink href={toHref({ to: '/catalog' })}>Catalog</NavLink>
          <NavLink href={toHref({ to: '/object-card' })}>Object Card</NavLink>
          <NavLink href={toHref({ to: '/map' })}>World map</NavLink>
          <NavLink href={toHref({ to: '/content' })}>Content</NavLink>
          <NavLink href={toHref({ to: '/content/blog' })}>Blog</NavLink>
          {isContentPage && (
            <NavLink
              className="content-search-link"
              href={toHref({ to: '/content' })}
              aria-label="Search website content"
            >
              <ContentSearchIcon/>
            </NavLink>
          )}
        </NavLinks>
      </Navbar>
    </header>
  );
}
