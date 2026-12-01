import { ContentSearchIcon } from './ContentSearchIcon.tsx';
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
import { handle } from '@globalise/common/uri';
import '@globalise/design/styles.css';
import './SiteNavbar.css';

const defaultObjectCardPath = `/${handle}/thesaurus:00caf575-0d33-49f0-83d7-3f550c681355`;

export function SiteNavbar() {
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
          <NavLink href={defaultObjectCardPath}>Object Card</NavLink>
          <NavLink href={toHref({ to: '/map' })}>World map</NavLink>
          <NavLink
            className="content-search-link"
            href={toHref({ to: '/content' })}
            aria-label="Search website content"
          >
            <ContentSearchIcon/>
          </NavLink>
        </NavLinks>
      </Navbar>
    </header>
  );
}
