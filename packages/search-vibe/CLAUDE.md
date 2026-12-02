# search-vibe

See `./README.md` for docs.

## Rules

- This CLAUDE.md contains leading instructions to work in this repo. It takes precedence.
- Never alter this file.
- Only work in packages/search-vibe. Report needed changes outside this package instead of making the changes yourself. One exception, approved by Lodewijk: the router change for tabs and per-tab facets (P4 in docs/TASKS.md), as its own PR into main.
- Work through docs/TASKS.md, one task at a time, in order. Each task goes on its own branch `search-vibe/<task-id>-<short-name>`, branched from search-vibe, with a PR into search-vibe. Never merge a PR yourself. Push only to search-vibe/* task branches (and the P4 branch).
- ARCHITECTURE.md: document the technical setup of this package and how it fits into the existing monorepo.
- MANUAL.md: overview of the features and how a user is expected to use them.
- DECISIONS.md: Document features and progress in. Never alter older decisions, overwrite by adding a new one, including the reason. When unsolvable problems arise, log the problem, the posed question or the decision, and continue with something else.
- Import from other packages, but do not alter them. Only change files in packages/search-vibe (and possibly pnpm-lock.yaml). Never alter, patch or inject into other packages, not even at runtime: no hacks. Do not alter the exported interface: SearchPage depends on it.
- Prefer existing dependencies.
- Keep the existing `/search` URL params: other parts of the app also depend on them.
- Follow the existing architecture, code style and conventions of this repo. Write clean, simple and human-readable code. Take time to refactor.
- Tests, lint and build pass on every commit and merge.
- Commit regularly with messages explaining what feature or fix is added, and why. Document plans, status, todos after a newline.
- Document features and example queries for users in markdown in this package. see package README.md for overview.
- When main changes, merge main into search-vibe (via a PR, like a task). Never rebase or force-push search-vibe or a task branch that has a PR: the dev team reviews the history later, and commits must keep their ids. Merge PRs with a merge commit only (squash and rebase are disabled in this repo).
- Before every session, collect all relevant docs and code.
- After every coding session, update the docs.
- After every coding session, clean up touched code, and spend ~10-20% on your effort of cleaning up and refactoring.
- Prefer fewer features that work properly instead of many unfinished ones.
