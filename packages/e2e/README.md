# e2e

Playwright tests against a production build of the app. All requests to other hosts are replayed from recorded responses in `fixtures/`, so the tests do not depend on live services:

- `fixtures/server/`: Server-side requests (Elasticsearch, facet labels), replayed by `scripts/mockServer.ts`
- `fixtures/browser/`: Browser requests, one HAR file per test, replayed with `page.routeFromHAR()`
- `fixtures/globalise.sql`: `document_text_range_mappings` rows of the documents the tests open, exported from the full `globalise.db`

## Run

From the repo root:

```bash
pnpm build:app
pnpm content:build --force
mkdir -p data
node packages/e2e/scripts/createGlobaliseDb.ts packages/e2e/fixtures/globalise.sql data/e2e-globalise.db

export GLOBALISE_DB=$PWD/data/e2e-globalise.db
export GLOBALISE_CONTENT=$PWD/packages/app/dist/content
export GLOBALISE_ELASTICSEARCH_URL=http://localhost:9200
export GLOBALISE_FACETS_URL=http://localhost:9201/facets.json

node packages/e2e/scripts/mockServer.ts &
NODE_ENV=production PORT=3000 MAX_LAG=10000 node packages/app/server.js &
E2E_URL=http://localhost:3000 pnpm --filter @globalise/e2e e2e
```

`MAX_LAG=10000` prevents `server.js` from rejecting requests as busy on a slow machine.

## Re-record

After the tests or the live data change, with network access and the full `globalise.db`:

1. Update `documentIds` in `scripts/createGlobaliseDbFixture.ts` to the documents the tests open
2. Export the database rows: `node packages/e2e/scripts/createGlobaliseDbFixture.ts /path/to/full/globalise.db`
3. Remove the old recordings: `rm -rf packages/e2e/fixtures/server packages/e2e/fixtures/browser`
4. Run the steps in [Run](#run), with `E2E_MOCK_MODE=record` for both the mock server and the tests, and `--retries 2` for the tests (the live scan image server sometimes fails):
   ```bash
   E2E_MOCK_MODE=record node packages/e2e/scripts/mockServer.ts &
   E2E_MOCK_MODE=record E2E_URL=http://localhost:3000 pnpm --filter @globalise/e2e e2e --retries 2
   ```
5. Remove requests cancelled during recording (saved with status -1, replay would serve them instead of the successful response): `node packages/e2e/scripts/removeFailedHarEntries.ts`
6. Restart the mock server without `E2E_MOCK_MODE`, run the tests again, then commit `packages/e2e/fixtures`
