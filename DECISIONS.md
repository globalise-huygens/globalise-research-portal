# Decisions

Logs from old to new: what was decided and why?

Older decisions are never changed. A decision that no longer holds is replaced by a new one that
names the old one and gives the reason.

## Task 1: baseline (2 December 2026)

### 1. Live indexes: nothing changed since the snapshot in TASKS.md

Checked `/_cat/indices`, `/_cat/aliases` and the mappings of `documents`, `autocomplete` and
`persons` on 2 December 2026. Indexes, aliases and document counts are the same as the snapshot of
2 December in TASKS.md. This is the snapshot to compare with in task 2.

| Index | Documents | Fields in the mapping |
| --- | --- | --- |
| `documents` → `annotated-documents.2026.11.05` | 337,817 | `annotatedText` (annotated_text), `title` (text), `archiveDescription`, `dateBucket`, `id`, `identifier`, `inventoryNumber`, `name`, `settlement` (keyword), `startDate`, `endDate` (date), `scanCount` (integer), `documentTypeIdPaths`, `eadIdPaths`, `professionIdPaths` (text, with `.tree`) |
| `autocomplete` | 771,467 | `labels` (completion), `type`, `identifier` (keyword). `preferredLabel` is in the source, not in the mapping. Types: Person 728,921, Ship 23,388, Concept 9,336, Place 7,207, FinancialExchange 2,068, Polity 277, Group 270 |
| `persons` → `persons.2026.11.04` | 729,245 | `identifier`, `titles`, `occupations`, `statuses`, `identities`, `relations` (keyword), `start`, `end` (date), `occupationIdPaths`, `statusIdPaths`, `identityIdPaths` (text, with `.tree`) |

What the data showed, for the tasks that need it:

- **No translation field** in `documents` yet (task 3).
- **`dateBucket` is empty**: no document has a value. The copied facet code asks for `dateBuckets`,
  which does not exist. `startDate` is filled for every document (1600 to 1805), so the date
  filter and histogram of tasks 3 and 7 can use `startDate` and `endDate`.
- **`documentTypeIdPaths` is filled for 24 documents** of 337,817. `eadIdPaths` is filled for all,
  `professionIdPaths` for 313,967. The Document Type facet stays nearly empty until the reindex.
- The open points of the snapshot (which organisation index, `persons` or `person-objects`) are
  not touched by task 1 and stay open for tasks 5 and 6.

### 2. Task branches are named `search-vibe-<task-id>-<short-name>`

The rules ask for `search-vibe/<task-id>-<short-name>`. Git cannot create that branch while the
branch `search-vibe` exists: a branch name cannot be both a branch and a folder of branches
(`cannot lock ref 'refs/heads/search-vibe/1-baseline': 'refs/heads/search-vibe' exists`). GitHub
has the same limit. The nearest name that works replaces the slash by a hyphen:
`search-vibe-1-baseline`. Everything else of the rule holds: branched from `search-vibe`, one pull
request into `search-vibe`, never merged by Claude.

To get the names of the rules, `search-vibe` itself would have to be renamed, which also means
changing the image build workflow (outside this package). Question for Lodewijk: is the hyphen
fine?

### 3. The search page is copied from `@globalise/search` as a whole, once

Task 1 says: build the page from what `@globalise/search` exports, and copy only what must change.
The package exports the page as one closed component (`Search`), plus `getSearchState`,
`getManifestSearchState` and `highlightDocumentQueryOptions`. None of the parts of the page are
exported, so a part cannot be replaced without owning the whole page, and every task from 2 to 8
replaces a part.

Options:

- **Render `Search` of `@globalise/search` and copy nothing.** Meets the criteria of task 1, but
  the first task that changes anything must then copy the whole page together with its own work.
- **Copy the whole page now, unchanged, in its own commit** (chosen). The copy is checked against
  the current search by an end-to-end test, and later commits show only real changes. This also
  follows decision 6 of TASKS.md: prefer copying over working around.

What is imported instead of copied: everything that is exported and does not have to change
(`getSearchState`), and the highlighting for the viewer, which stays in `@globalise/search`. The
full list of copies is in ARCHITECTURE.md.

Cost: the app loads both packages, so the server fetches the labels of the facets once for each
package.

### 4. Known gaps of the current search are kept in the copy

The baseline is the current search, with what it does not do yet. Kept on purpose, with the task
that solves it:

- The date range does not filter, and its histogram shows example numbers (tasks 3 and 7).
- A result shows "TODO" for its dates, scans and archive, and the raw result as JSON (tasks 6
  and 8).
- `sort` and `page` are read from and kept in the url, but do not change the results. Selecting a
  facet drops them from the url. More results load by scrolling (task 6).
- A query with a mistake (an unclosed bracket or quote, `near(a)`) is searched as well as possible
  without a message (tasks 2 and 4).
- A place or person picked from the suggestions is searched by its label as plain words (task 3).
- The selected query expansions are shown but do not change the search: nothing sends them to
  Elasticsearch. Task 3 says expansion "still applies" to plain words; in the current code it
  never did, so task 3 has to build it.

### 5. A failed or empty search shows a message (more than the current search)

The definition of done says the search never shows a blank page or an uncaught error. The current
search does both: `type:constructor` replaces the whole page, navigation included, with the error
page of the route ("Something went wrong!"), and a search that finds nothing leaves the list blank.

Added in this package: `RequestErrorBoundary` around the result list and around each facet, and
"No documents found." in the result list. The boundary uses `CatchBoundary` of TanStack Router,
which is already a dependency; there was no error boundary in the repo to reuse. It resets on the
next search.

Not solved: the message appears after about 8 seconds, because the request is retried three times
first (the default of TanStack Query). Kept, because retries help with a network error, and tasks
2 and 4 report a query error before any request is sent. The retry message for failed requests is
task 12.

### 6. Query expansion is tested with a mocked service

`https://kweepeer.dev.huc.knaw.nl` answers 403 from outside the HuC network, for the current
search too. The page then shows no expansions, and searches as usual. The end-to-end tests cover
both: the service mocked with one expansion of *paard*, and the service answering 403. The real
expansions were not seen while building this task. Question for the dev team: will the service be reachable
for the portal at launch?

### 7. End-to-end tests compare with the current search, on two dev servers

"Shows the same results as the current search" is tested literally: `sameAsCurrentSearch` opens
the same url in this search (dev server with `VITE_SEARCH_VIBE=true`) and in the current search
(dev server without the flag) and compares titles, snippets, selected filters, facet values with
their counts, and the url. It was checked that the test fails when the two differ.

- The tests and their config are in `e2e/` of this package, with the setup of `packages/e2e`
  (`@playwright/test` 1.61.1, already in the lockfile). The folder has its own `tsconfig.json`, so
  the tests get Node types without giving them to the browser code.
- The config starts both dev servers when they are not running. Two Vite dev servers of the same
  app ran side by side without problems.
- The example of task 1, `/search?q=paard&document_type=…`, finds nothing, because no document with
  *paard* has a document type (see decision 1). It is compared anyway (both find nothing), next to
  urls that do find documents: a profession, an archive with `sort` and `page`, and a document
  type without a query (18 documents).
- The offset database `data/globalise.db` (P6) is not in this checkout. The tests ran with
  `GLOBALISE_DB` pointing to the database of the sibling checkout `../globalise-research-portal`.

### 8. Dependencies follow `@globalise/search`

`package.json` lists the same dependencies as `@globalise/search`, plus `@globalise/search` itself
and `@playwright/test`. No new dependencies in the lockfile. Like `@globalise/search`, the package
uses `@tanstack/react-query`, `@tanstack/react-start` and `@tanstack/react-router` without listing
them: they come with the app.

### 9. Code review of task 1: what changed, and what replaces decision 5

A fresh session ran `/code-review` on the branch. Seven findings; each is fixed or answered here.

1. **"Scrolling stops loading results after a search that found nothing."** Not reproduced: in the
   browser, more results load after an empty search, with and without the change. Still, the list
   now always contains the element that triggers loading, so this does not depend on how React
   treats a list that was hidden. New test: "loads more results at the end of the list, also after
   a search that found nothing".
2. **A failed search stayed failed.** True, and it replaces a line of decision 5 ("It resets on the
   next search"): TanStack Query keeps a failed request for five minutes and showed it again as
   failed without asking the server, for example after searching something else and coming back.
   Now `RequestErrorBoundary` forgets failed requests when it shows its message, and the message
   has a "Try again" button. Every later search asks the server again. New tests: "sends a failed
   search again with Try again" and "… when it is searched again later".
3. **One failed request for the values of a facet broke that facet for every visitor until the
   server restarts.** True, and it comes from the copied code: the server keeps the values of a
   facet without a query in memory, also when the request failed. Fixed in this package
   (`elasticsearch/cachePromise.ts`, with unit tests). `@globalise/search` still has it; reported
   in the pull request under "Needed outside this package".
4. **The reason of a failed search could be an internal message** of Elasticsearch or of the
   validation. True. This replaces the other line of decision 5 (the reason in the result list):
   the message is now the same for every failure, "This search could not be run. Check the query,
   or try again." Messages that name the mistake in a query come with tasks 2 and 4, before a
   request is sent.
5. **The tests could run against the wrong search**, when a dev server of the current search was
   already running on port 5173. Fixed: the tests use their own ports, 5183 and 5184.
6. **The path of the database was wrong for a checkout in a folder with a space.** Fixed
   (`fileURLToPath`).
7. **The branch name does not follow the rule.** See decision 2: waiting for Lodewijk's answer.

The review also found three sentences in the docs that did not match the code. They are corrected.

### 10. The search-to-viewer test is retried, because the viewer is flaky

`searchToViewer` ("opens the first snippet on scan with hit highlighted") fails now and then: the
viewer opens at scan 601 with the search hits, but the text is not scrolled to the hit, so the hit
is not on screen. Run six times one after another, it failed 3 times against the current search
(no code of this package involved) and 1 time against this search. The second test, with the
diplomatic view, did not fail.

The cause is in the viewer, outside this package, so it is not solved here. The two tests of this
file are retried up to two times, so the test run stays usable for the next tasks; Playwright
reports a test that needed a retry as "flaky". No other test is retried. Reported in the pull
request under "Needed outside this package".

### 11. The review of GitHub Copilot on the pull request

Copilot reviewed the first push of the pull request and left five comments. Three were the same
as findings 1, 2 and 3 of decision 9, already fixed. The other two came with the copied code and
are fixed in this package:

- **The open and close buttons of the facets were all called "Close" or "Open"** for a screen
  reader, without the name of the facet. They are now called "Close Archive", "Open Date", and so
  on. `@globalise/search` still has this.
- **When loading more results failed, nothing told the user.** The list now says "More results
  could not be loaded." with "Try again". New test: "tells when more results cannot be loaded, and
  loads them with Try again".

### 12. Answers of Lodewijk on the open questions of task 1 (2 December 2026)

- **Branch names: the hyphen is fine.** Task branches are named `search-vibe-<task-id>-<short-name>`
  from here on. This settles the question of decision 2.
- **Query expansion runs at `https://kweepeer.globalise.nl`.** This replaces decision 6. The search
  of this package now asks that address; it answers from every network. The end-to-end test of the
  expansions no longer mocks the service: it checks the real variants of *paard*. Only the test
  for a service that does not answer still mocks it. `@globalise/search` still asks the old
  address (`kweepeer.dev.huc.knaw.nl`), which answers 403 outside the HuC network, so the current
  search shows no expansions there. Reported in the pull request.
- **A new offset database is at `/Volumes/storage/globalise.db`** on Lodewijk's machine (P6). Run
  the tests with `GLOBALISE_DB=/Volumes/storage/globalise.db`. All 24 end-to-end tests pass with it.

The flaky viewer test of decision 10 is not caused by the old database. With the new one, the test
"opens the first snippet on scan with hit highlighted" was run eight times one after another on
each search, each run with up to two retries: this search passed 5 times at once, 2 times after a
retry and failed 1 time; the current search passed 4 times at once, 2 times after a retry and
failed 2 times. So the two retries of decision 10 are not always enough, and the cause stays in
the viewer.

## Setup change (2 December 2026, afternoon)

### 13. The search is built in `packages/search` itself; task 1 moved there

The dev team revised upstream PR #296: no separate `search-vibe` package, no `VITE_SEARCH_VIBE`
flag, and the rules (`CLAUDE.md`) and these docs at the root of the repo. Lodewijk merged the
revision into the fork (PR #3). This replaces decision 3 (the copy), decision 7 (comparing with the
current search on two dev servers) and decision 8 (dependencies of the copy).

Task 1 was moved, not redone (PR "Move task 1 into packages/search", by Claude Opus 5.5):

- The changes made in the copy after copying it (commits `02ba215f..c7494ddf`) were replayed on
  `packages/search` unchanged. `packages/search/src` now equals the final copy, apart from the
  name of the page component (`SearchVibe` → `Search`). The known gap of decision 4 that task 1
  fixed in the copy (a failed facet request cached until a restart) is now fixed in the search
  itself.
- The end-to-end tests moved to `packages/e2e`: `searchPage`, `searchUrl` and their helper as they
  were; the retries of decision 10 went to the existing `searchToViewer`; `sameAsCurrentSearch`
  was dropped, because there is only one search left to compare. The Playwright config of
  `packages/e2e` now starts the app itself, with `GLOBALISE_DB`, as the config of the copy did.
- The docs moved to the root. `ARCHITECTURE.md` was rewritten for `packages/search`; this file
  keeps the earlier decisions as they were; `MANUAL.md` is the manual of the copy, with the
  reference to the flag removed. The screenshots of task 1 are in `docs/screenshots/task-1`. The
  branch `search-vibe-1-baseline` stays, because PR #2 shows its screenshots from there.

Checked after the move: `pnpm build` passes (350 unit tests), and all 19 end-to-end tests pass
with `GLOBALISE_DB=/Volumes/storage/globalise.db` (the viewer test needed its retry once, as in
decision 12).
