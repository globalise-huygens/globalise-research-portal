# Globalise Research Portal

Integrate globalise design with search and document components.

Demo: https://dev.globalise.nl/

## Development

- First time: `pnpm install`

- Start: `pnpm start`
- Test: `pnpm test`
- Build: `pnpm build`
- Check types: `pnpm typecheck`

## Content 

See [packages/content](packages/content/README.md)

## Packages

Adding a new package:
 - add path to root tsconfig.json
 - add dependency to consuming package.json
 - add path to consuming tsconfig.json

## nginx + db + compose

`docker-compose.yaml` example setup with nginx proxy and mounted db.
Start: `docker compose up -d`, and open http://127.0.0.1:3000.

- `globalise-research-portal` is build by CI, pushed to public `ghcr.io/globalise-huygens/globalise-research-portal:latest` 
- sqlite db is mounted from `./data/globalise.db` to `/data/globalise.db`, and configured with `GLOBALISE_DB`
- `nginx` is published on port 3000

## Social sharing images

Pages use the 1200 × 630 PNG at `packages/app/public/og/globalise.png` by default.
Content pages with an editorial `hero.src` use that image instead, together with
`hero.alt` (or the page title when alt text is unavailable). Hero dimensions are
not inferred from the default card. Image URLs are resolved against the serving
origin during server rendering and client navigation.

Edit `packages/app/seo/card.html` to change the default card. Its logo is a static
export of the existing design-system `LogoLockup`; its manuscript image comes
from the content repository's Gazetteer article (`Liesvelt.jpg`), credited there
to Nationaal Archief under CC0. The source assets are kept alongside the template
so regeneration does not depend on the content build or a network request.

Regenerate the checked-in PNG using `pnpm seo:image` after installing the e2e
Playwright browser (`pnpm --filter @globalise/e2e exec playwright install chromium`).
To use an installed Google Chrome instead, run `PLAYWRIGHT_CHANNEL=chrome pnpm seo:image`.
The generator uses the existing e2e Playwright dependency; it is not needed by
the production app. Inspect the regenerated PNG before committing it.

Content pages also emit schema.org JSON-LD: `BlogPosting` for archived posts,
`Article` for guides, tutorials and themes, and `WebPage` for other content. The
homepage emits `WebSite`. Blog bylines and publication dates come from the same
fields used by the page; absent facts are omitted rather than inferred.

The content build reserves space for body images using local image dimensions or
a bounded HTTPS header probe (at most a 128 KB buffer, a five-second timeout,
four concurrent requests, and a cache shared across the build). Unreadable or
unavailable remote dimensions produce a warning and leave the image usable.
The first body image stays eager; later images use native lazy loading. Explicit
author loading and decoding hints are preserved. Hero images remain eager.

The repository currently disallows all crawling in `robots.txt`. Canonical URLs,
a production XML sitemap, and production crawling rules still need an agreed
public domain and indexing policy before launch.
