# Architecture

How this package is set up, how it uses the other packages, and where the work of the next tasks
goes. Update this file when the code changes.

## What this package is

`@globalise/search-vibe` is the search page of the portal, built task by task from
[TASKS.md](TASKS.md). It replaces the search page of `@globalise/search` when the app is built or
started with `VITE_SEARCH_VIBE=true`:

```text
packages/app/src/SearchPage.tsx
  VITE_SEARCH_VIBE === 'true'  →  <SearchVibe autoFocus/>   (this package)
  otherwise                    →  <Search autoFocus/>       (@globalise/search)
```

The exported interface is `SearchVibe({ autoFocus?: boolean })` in `src/index.ts`. `SearchPage`
depends on it, so it does not change.

Status after task 1: the page does what the search of `@globalise/search` does, shows a failed or
empty search as a message, and has its own end-to-end tests.

## How a search runs

1. **Url.** The route `/search` (in `@globalise/router`) validates the url parameters: `q`, `sort`,
   `page` and the facet keys `date`, `ead`, `profession` and `document_type`.
2. **State.** `SearchVibe` gives these to `FacetedSearch` (`@knaw-huc/faceted-search-react`) as the
   search state (`url/searchUrlParams.ts`), and writes every change of the state back to the url.
3. **Query.** The components read the state with the hooks of `FacetedSearch`. `getSearchState`
   (from `@globalise/search`) parses `q` into a query tree with the parser of
   `@knaw-huc/searchfield`.
4. **Requests.** `queries/*` are the TanStack Query options, one per request. They call the server
   functions in `elasticsearch/*.server.ts` (`createServerFn`), which run on the server.
5. **Elasticsearch.** A server function looks up the index in `indices/`, compiles the query tree
   to an Elasticsearch query (`indices/documents/parseQuery.server.ts`), adds the selected facets
   (`elasticsearch/elastic.server.ts`) and queries `https://search.globalise.nl`.
6. **Results.** `indices/documents/toResult.ts` maps a hit to a result. Its highlighted snippets
   are shown by `Mention`, which links to the viewer.

## Package layout

```text
src/
  index.ts                  the export: SearchVibe
  SearchVibe.tsx            url ↔ search state, wraps the page in FacetedSearch
  Layout.tsx                the page: search bar, selected filters, facets, results
  SearchField.tsx           search bar (CodeMirror, from @knaw-huc/searchfield) with its buttons
  Selection.tsx             chips of the selected filters
  Facets.tsx                the facets of the router's facet definitions
    Facet.tsx               the collapsible frame of a facet
    HierarchyFacet.tsx      tree of values with counts (archive, profession, document type)
    RangeFacet.tsx          range with a histogram (date)
    Histogram.tsx
  ResultsHeader.tsx         query expansion
  Results.tsx               result list, loads the next page when scrolled to the end
    Result.tsx              result card
    Mention.tsx             snippet, links to the viewer
  RequestErrorBoundary.tsx  shows a failed request as a message with "Try again", in place
    RequestError.tsx        the message
  queryExpansion/           expansions of the search terms (from the kweepeer service)
  queries/                  TanStack Query options, one per request
  elasticsearch/            server functions and what they share
  indices/                  per index: Elasticsearch index, query compiler, facets, result
  url/                      url parameters ↔ search state
  utils/
  query/                    tests of the query language (grows in task 2)
e2e/                        Playwright tests and their config
docs/                       this file, MANUAL.md, DECISIONS.md, TASKS.md, screenshots
```

## What is reused from which package

Other packages are imported, never changed.

| Package | What is used |
| --- | --- |
| `@globalise/search` | `getSearchState` and its type `GlobaliseSearchState`. The viewer keeps using its `highlightDocumentQueryOptions` and `getManifestSearchState` for the highlights of a search hit |
| `@globalise/router` | The `/search` route (`getRouteApi`), the url parameters (`validateSearchUrlParams`, `SearchUrlParams`), the facet definitions (`facets`), `toViewerHref`, `useSearch` |
| `@knaw-huc/searchfield` | The search bar (`@knaw-huc/searchfield/react`), the parser (`getQuery`) and the query tree (`TreeQuery`) |
| `@knaw-huc/faceted-search-react` | `FacetedSearch` and its hooks: the search state, the facet selections, paging |
| `@globalise/design` | Styles, icons, `Checkbox`, `Spinner`, `EntityBadge`, `MarkedText`, `useIsMobile` and more |
| `@globalise/common` | `parseDocumentName`, `getPresentationFamily`, `getSVGElement` |
| `react-aria-components` | Accessible parts: disclosure, tree, slider, popover, menu |
| `@tanstack/react-query`, `@tanstack/react-start`, `@tanstack/react-router` | Requests, server functions, and `CatchBoundary` for the error message. Not listed in `package.json`, as in `@globalise/search`: they come with the app |
| `@elastic/elasticsearch`, `zod`, `d3` | Elasticsearch client, validation of requests, histogram scales |

## What is copied from `@globalise/search`

`@globalise/search` exports its page as one closed component, `Search`. None of its parts or
server functions are exported, and every task from 2 to 8 changes a part of it. So the page was
copied once, unchanged, in one commit (see [DECISIONS.md](DECISIONS.md)). File names and folders are
the same as in `packages/search/src`, to make a later merge back simple.

| Copied from `packages/search/src` | Changed since the copy |
| --- | --- |
| `Search.tsx`, `Search.module.css` | Renamed to `SearchVibe` |
| `Layout`, `SearchField`, `Selection`, `Facets`, `Histogram`, `Result`, `ResultsHeader`, `Mention` (`.tsx` and `.module.css`), `Facet.module.css` | No |
| `Results.tsx`, `Results.module.css` | `getSearchState` from `@globalise/search`; error messages, also for the next page; "No documents found." |
| `Facet.tsx` | Error message; the open and close button is named after its facet |
| `HierarchyFacet`, `RangeFacet` (`.tsx` and `.module.css`) | `getSearchState` from `@globalise/search` |
| `queryExpansion/*` | The address of the kweepeer service |
| `queries/*` (without `highlightDocumentQueryOptions`) | Type `GlobaliseSearchState` from `@globalise/search` |
| `elasticsearch/`: `autocomplete.server`, `client.server`, `elastic.server`, `search.server`, `rangeFacetItems.server`, `labels.server`, `parseAnnotatedText` (with its test and test text) | No |
| `elasticsearch/hierarchyFacetItems.server.ts` | Forgets a failed request for the facet values instead of caching it (`cachePromise.ts`, new) |
| `indices/*` (with the test of `parseQuery.server`) | No |
| `url/*` (with its test) | Tests for `sort` added |
| `utils/useActiveIndex.ts` | No |

Not copied: `utils/getSearchState.ts` and `utils/getManifestSearchState.ts` (exported, so imported),
and the highlighting for the viewer (`highlightDocument.server.ts` and its offset helpers).

Because the app loads both packages, two things exist twice on the server: each `labels.server.ts`
fetches the labels of the facets, and each `hierarchyFacetItems.server.ts` keeps its own cache of
facet values.

## Tests

- **Unit tests** (Vitest, `src/**/*.spec.ts`): run with `pnpm test` from the root.
- **End-to-end tests** (Playwright, `e2e/*.e2e.ts`): run with
  `pnpm --filter @globalise/search-vibe e2e` against the live index. The setup is the same as in
  `packages/e2e`. The config (`e2e/playwright.config.ts`) starts two dev servers when they are not
  running yet: this search at `http://localhost:5183` (`E2E_URL`) and the current search at
  `http://localhost:5184` (`E2E_BASELINE_URL`). The ports differ from the port of `pnpm start`, so
  the tests cannot pick up a dev server of the other search by accident.
  - `searchPage`: what the page shows. `searchUrl`: the url parameters. `searchToViewer`: from a
    snippet to the highlighted hit in the viewer (retried: the viewer is flaky, see DECISIONS.md).
    `sameAsCurrentSearch`: compares this search with the current search, url by url.
  - `e2e/searchPage.ts` holds the locators that the tests share.
  - The viewer highlights need the offset database: `data/globalise.db` in the root, or
    `GLOBALISE_DB=<path>`.

## Plan for tasks 2–8

Each task replaces a part of the copied page. Where the work lands:

| Task | What | Where |
| --- | --- | --- |
| 2 | Parser and diagnostics for the full query language | New `src/query/`: grammar and query tree, copied from `@knaw-huc/searchfield` and extended. Replaces `getSearchState` of `@globalise/search` |
| 3 | Field registry and the Documents query | New `src/fields/` (the registry, one data file). `indices/documents/parseQuery.server.ts` becomes the compiler of the new query tree. `elasticsearch/elastic.server.ts` gets the date filter |
| 4 | Search bar | `SearchField.tsx`, with highlighting, pills and diagnostics from `src/query/` |
| 5 | Autocomplete | `elasticsearch/autocomplete.server.ts` and the autocomplete of the search bar, with sources from the registry |
| 6 | Tabs per object type | `indices/` gets an index per tab, `utils/useActiveIndex.ts` reads the tab from the url, `Layout.tsx` gets the tabs, `Results.tsx` and `Result.tsx` a result per type. Needs the router change (P4) |
| 7 | Facets per tab | `Facets.tsx` and `indices/*/facets.ts` instead of the router's one list of facets; `elasticsearch/rangeFacetItems.server.ts` gets real counts |
| 8 | Snippets, highlights and the viewer | `Mention.tsx`, `elasticsearch/parseAnnotatedText.ts`, and the query that is passed to the viewer |

`sameAsCurrentSearch` compares plain queries only. When a task changes on purpose what a plain
query finds, that task changes the test and logs it in `DECISIONS.md`.
