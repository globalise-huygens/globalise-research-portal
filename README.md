# Globalise Research Portal

Integrate globalise design with search and document components.

Demo: https://dev.globalise.nl/

Docs:
- [Architecture](./ARCHITECTURE.md)
- [Content](packages/content/README.md): (package) editorial pages
- [Design](packages/design/README.md): (package) design system and naming
- [Diplomatic](packages/diplomatic/README.md): (package) diplomatic view
- [E2e](packages/e2e/README.md): (package) end-to-end tests and social sharing images
- [Searchfield](packages/searchfield/README.md): (package) search field and query syntax

## Development

- First time: `pnpm install`
- Start: `pnpm start`
- Test: `pnpm test`
- E2e: `pnpm e2e`
- Build: `pnpm build`
- Check types: `pnpm typecheck`

## Packages

Adding a new package:
- add path to root tsconfig.json
- add dependency to consuming package.json
- add path to consuming tsconfig.json

## nginx + db + compose

`docker-compose.yaml` example setup with nginx proxy and mounted db.
Start: `docker compose up -d`, and open http://127.0.0.1:3000.

- `globalise-research-portal` is built by CI, pushed to public `ghcr.io/globalise-huygens/globalise-research-portal:latest`
- sqlite db is mounted from `./data/globalise.db` to `/data/globalise.db`, and configured with `GLOBALISE_DB`
- server functions return a 503 when event loop lags more than `MAX_LAG` ms; default `70`
- `nginx` is published on port 3000
