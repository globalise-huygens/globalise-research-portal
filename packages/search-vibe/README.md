# search-vibe

Vibecoded version of `@globalise/search`: the search page of the portal, built task by task from
[docs/TASKS.md](docs/TASKS.md).

## Run

```sh
pnpm start:vibe
```

Then open <http://localhost:5173/search>. Snippets that open in the viewer need the offset database
at `data/globalise.db` in the root of the repo.

## Test

```sh
pnpm test                                   # unit tests of all packages
pnpm --filter @globalise/search-vibe e2e    # end-to-end tests of this package, against the live index
```

The end-to-end tests start the dev servers they need: this search, and the current search to
compare it with. Use `GLOBALISE_DB=<path>` when the database is somewhere else.

## Overview

Status: task 1 of 12 is done.

- The search page of `@globalise/search`, copied into this package to build on: search bar with
  suggestions, result list with snippets that open in the viewer, facets for archive, profession,
  document type and date, and query expansion.
- The same url parameters as the current search: `q`, `sort`, `page`, `ead`, `profession`,
  `document_type` and `date`.
- A search that fails or finds nothing says so, instead of an error page or a blank list.

Queries to try: `paard`, `"wilde paarden"`, `paard NOT zadel`, `place:batavia`,
`near(paard, zadel, 5)`. More in the [manual](docs/MANUAL.md).

## Documentation

- [docs/TASKS.md](docs/TASKS.md): the task list, with the acceptance criteria per task
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the package is set up and what it reuses
- [docs/MANUAL.md](docs/MANUAL.md): how to search, with example queries
- [docs/DECISIONS.md](docs/DECISIONS.md): what was decided and why
- [CLAUDE.md](CLAUDE.md): the rules for working in this package
