# Architecture

How the search is set up, how it uses the other packages, and where the work of the next tasks
goes. Update this file when the code changes.

## Where the search lives

The search page of the portal is `@globalise/search` (`packages/search`), built task by task from
[TASKS.md](TASKS.md). `packages/app/src/SearchPage.tsx` renders its `Search` component on the route
`/search`. The viewer (`packages/app/src/ManifestPage.tsx`) uses `getManifestSearchState` and
`highlightDocumentQueryOptions` from the same package to highlight a search hit.

Until the afternoon of 2 December the work happened in a copy, `packages/search-vibe`. Task 1 was
built there and then moved into `packages/search`; see [DECISIONS.md](DECISIONS.md), decision 13.

## How a search runs

1. **Url.** The route `/search` (in `@globalise/router`) validates the url parameters: `q`, `sort`,
   `page` and the facet keys `date`, `ead`, `profession` and `document_type`.
2. **State.** `Search` gives these to `FacetedSearch` (`@knaw-huc/faceted-search-react`) as the
   search state (`url/searchUrlParams.ts`), and writes every change of the state back to the url.
3. **Query.** The components read the state with the hooks of `FacetedSearch`.
   `utils/getSearchState.ts` parses `q` into a query tree with the parser of
   `@knaw-huc/searchfield` (`packages/searchfield`), with the fields of the field registry
   (`fields/fieldRegistry.ts`). See "The query language" below.
4. **Requests.** `queries/*` are the TanStack Query options, one per request. They call the server
   functions in `elasticsearch/*.server.ts` (`createServerFn`), which run on the server.
5. **Elasticsearch.** A server function looks up the index in `indices/`, compiles the query tree
   to an Elasticsearch query (`indices/documents/parseQuery.server.ts`), adds the selected facets
   (`elasticsearch/elastic.server.ts`) and queries `https://search.globalise.nl`.
6. **Results.** `indices/documents/toResult.ts` maps a hit to a result. Its highlighted snippets
   are shown by `Mention`, which links to the viewer.

## Package layout

```text
packages/search/src/
  index.ts                  exports: Search, getSearchState, getManifestSearchState,
                            highlightDocumentQueryOptions
  Search.tsx                url ↔ search state, wraps the page in FacetedSearch
  Layout.tsx                the page: search bar, selected filters, facets, results
  SearchField.tsx           search bar (CodeMirror, from @knaw-huc/searchfield) with its buttons
  Selection.tsx             chips of the selected filters
  Facets.tsx                the facets of the router's facet definitions
    Facet.tsx               the collapsible frame of a facet, with an error message
    HierarchyFacet.tsx      tree of values with counts (archive, profession, document type)
    RangeFacet.tsx          range with a histogram (date)
    Histogram.tsx
  ResultsHeader.tsx         query expansion
  Results.tsx               result list, loads the next page when scrolled to the end
    Result.tsx              result card
    Mention.tsx             snippet, links to the viewer
  RequestErrorBoundary.tsx  shows a failed request as a message with "Try again", in place
    RequestError.tsx        the message
  queryExpansion/           expansions of the search terms (kweepeer.globalise.nl)
  queries/                  TanStack Query options, one per request
  elasticsearch/            server functions and what they share, including the highlighting
                            for the viewer (highlightDocument.server.ts and its offset helpers)
  indices/                  per index: Elasticsearch index, query compiler, facets, result
  fields/                   the field registry: the fields of the query language
  url/                      url parameters ↔ search state
  utils/                    getSearchState, getManifestSearchState, useActiveIndex
```

## The query language

The parser is in `packages/searchfield/src/lucene/` (task 2), so the search bar can highlight with
the same grammar (task 4).

```text
packages/searchfield/src/
  getQuery.ts               getQuery(source, { fields, defaultOperator, tree }):
                            { source, lucene, query, diagnostics }
  lucene/
    lucene.grammar          the Lezer grammar; `pnpm --filter @knaw-huc/searchfield parser`
    parser.ts, parser.terms.ts
                            generated from it (add the `/* eslint-disable */` line by hand)
    tokens.ts               reads `NOT IN` as one token where it fits, so `IN` stays a word
    ast/types.ts            the query tree, the diagnostics, and QueryField (name, aliases, kind)
    ast/parseQuery.ts       syntax tree → query tree, with the diagnostics found on the way
    ast/syntaxDiagnostics.ts
                            messages for the error nodes of the syntax tree
    ast/validateQuery.ts    the rules that depend on context: inside ( … )~N, inside
                            translation:( … ), both sides of NOT IN, regions
    ast/fields.ts           finds a field by name or alias; which kinds are in the text
    ast/printQuery.ts       query tree → query text, which parses to the same tree
```

- **The grammar knows no field names.** Any word before `:` is a field; the field list that
  `getQuery` gets decides what it is. `packages/search` passes `fieldRegistry`. Without a list every
  field counts, as written. A new field is a line in the registry.
- **The query tree** (`TreeQuery`) has a node per construct: `term`, `phrase`, `prefix-wildcard`,
  `wildcard`, `fuzzy`, `regex`, `and`, `or`, `not`, `field`, `any` (`ship:*`), `year`, `entity` (a
  picked suggestion), `proximity` (`( … )~N`) and `not-in`, plus `near`, `containing` and
  `notcontaining` of the earlier syntax. Each node has its `span` in the source.
- **Diagnostics** have a position, a severity (`error`: can't be searched as written; `warning`:
  searched, but maybe not as meant) and a message. The query tree leaves out what can't be read.
- **Compiler.** `indices/documents/parseQuery.server.ts` still compiles the tree of task 1, and
  runs the new nodes that mean the same as old ones (`proximity` as `near`, `not-in` as
  `notcontaining`). Task 3 replaces it with a compiler driven by the registry.

## What is used from other packages

| Package | What is used |
| --- | --- |
| `@globalise/router` | The `/search` route (`getRouteApi`), the url parameters (`validateSearchUrlParams`, `SearchUrlParams`), the facet definitions (`facets`), `toViewerHref`, `useSearch` |
| `@knaw-huc/searchfield` (`packages/searchfield`) | The search bar (`@knaw-huc/searchfield/react`), the parser (`getQuery`), the printer (`printQuery`), the query tree (`TreeQuery`) and `QueryField` |
| `@knaw-huc/faceted-search-react` | `FacetedSearch` and its hooks: the search state, the facet selections, paging |
| `@globalise/design` | Styles, icons, `Checkbox`, `Spinner`, `EntityBadge`, `MarkedText`, `useIsMobile` and more |
| `@globalise/common` | `parseDocumentName`, `getPresentationFamily`, `getSVGElement` |
| `react-aria-components` | Accessible parts: disclosure, tree, slider, popover, menu |
| `@tanstack/react-query`, `@tanstack/react-start`, `@tanstack/react-router` | Requests, server functions, and `CatchBoundary` for the error message. They come with the app |
| `@elastic/elasticsearch`, `zod`, `d3` | Elasticsearch client, validation of requests, histogram scales |

## Tests

- **Unit tests** (Vitest, `*.spec.ts` next to the code): run with `pnpm test` from the root.
- **End-to-end tests** (Playwright, `packages/e2e/src/*.e2e.ts`): run with
  `pnpm --filter @globalise/e2e exec playwright test` against the live index. The config starts the
  app at `http://localhost:5173` (`E2E_URL`) unless it already runs.
  - `searchPage`: what the page shows. `searchUrl`: the url parameters. `searchToViewer`: from a
    snippet to the highlighted hit in the viewer (retried: the viewer doesn't always scroll to the
    hit, see DECISIONS.md, decision 10). `queryLanguage`: the syntax of task 2 reaches the index.
  - `searchPage.ts` holds the locators that the tests share.
  - The viewer highlights need the offset database: `data/globalise.db` in the root, or
    `GLOBALISE_DB=<path>`. On Lodewijk's machine it is at `/Volumes/storage/globalise.db`.

## Run

```sh
pnpm start      # then open http://localhost:5173/search
```

Snippets that open in the viewer need the offset database, as for the tests:
`GLOBALISE_DB=<path> pnpm --filter @globalise/app dev`, or put it at `data/globalise.db`.

## Plan for tasks 3–8

Task 2 (the parser) is done: see "The query language".

| Task | What | Where |
| --- | --- | --- |
| 3 | Field registry and the Documents query | `fields/fieldRegistry.ts` gets per field the tabs and how each index searches it. `indices/documents/parseQuery.server.ts` becomes the compiler of the new query tree. `elasticsearch/elastic.server.ts` gets the date filter. Query expansion builds on upstream #289 (DECISIONS.md, decision 15) |
| 4 | Search bar | `SearchField.tsx` and `packages/searchfield`, with highlighting, pills and the diagnostics of `getQuery`. The bar gets the registry as `fields` |
| 5 | Autocomplete | `elasticsearch/autocomplete.server.ts` and the autocomplete of the search bar, with sources from the registry |
| 6 | Tabs per object type | The `tab` url parameter and per-tab facet keys in `@globalise/router`; `indices/` gets an index per tab, `utils/useActiveIndex.ts` reads the tab from the url, `Layout.tsx` gets the tabs, `Results.tsx` and `Result.tsx` a result per type |
| 7 | Facets per tab | `Facets.tsx` and `indices/*/facets.ts` instead of the router's one list of facets; `elasticsearch/rangeFacetItems.server.ts` gets real counts |
| 8 | Snippets, highlights and the viewer | `Mention.tsx`, `elasticsearch/parseAnnotatedText.ts`, `highlightDocument.server.ts` and `getManifestSearchState`, so the viewer highlights every query the search understands |
