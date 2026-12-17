# e2e

Playwright end-to-end tests for the portal, run with `pnpm e2e`.

## Social sharing images

Pages use the 1200 × 630 PNG at `packages/app/public/og/globalise.png` by default. Content pages with an editorial `hero.src` use that image instead, together with `hero.alt` (or the page title when alt text is unavailable). Hero dimensions are not inferred from the default card. Image URLs are resolved against the serving origin during server rendering and client navigation.

Edit `packages/app/seo/card.html` to change the default card. Its logo is a static export of the existing design-system `LogoLockup`; its manuscript image comes from the content repository's Gazetteer article (`Liesvelt.jpg`), credited there to Nationaal Archief under CC0. The source assets are kept alongside the template so regeneration does not depend on the content build or a network request.

Regenerate the checked-in PNG using `pnpm seo:image` after installing the Playwright browser (`pnpm --filter @globalise/e2e exec playwright install chromium`). To use an installed Google Chrome instead, run `PLAYWRIGHT_CHANNEL=chrome pnpm seo:image`. The generator in `scripts/generateOgImage.mjs` reuses the e2e Playwright dependency; it is not needed by the production app. Inspect the regenerated PNG before committing it.

The repository currently disallows all crawling in `robots.txt`. Canonical URLs, a production XML sitemap, and production crawling rules still need an agreed public domain and indexing policy before launch.
