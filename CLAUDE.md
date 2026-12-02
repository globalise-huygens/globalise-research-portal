# search-vibe

## Rules

- This CLAUDE.md contains leading instructions to work in this repo. It takes precedence.
- Never alter this file.
- ARCHITECTURE.md: document the technical setup of the search and how it fits into the existing monorepo.
- MANUAL.md: overview of the features and how a user is expected to use them.
- DECISIONS.md: Document features and progress in. Never alter older decisions, overwrite by adding a new one, including the reason. When unsolvable problems arise, log the problem, the posed question or the decision, and continue with something else.
- Import from other packages before writing new functions.
- Prefer existing dependencies.
- Follow the existing architecture, code style and conventions of this repo. Write clean, simple and human-readable code. Take time to refactor.
- Tests, lint and build pass on every commit and merge.
- Commit regularly with messages explaining what feature or fix is added, and why. Document plans, status, todos after a newline.
- Document features and example queries for users in MANUAL.md.
- Before every session, collect all relevant docs and code.
- After every coding session, update the docs.
- After every coding session, clean up touched code, and spend ~10-20% on your effort of cleaning up and refactoring.
- Prefer fewer features that work properly instead of many unfinished ones.

## Workflow in this fork (added by Lodewijk)

- Work through TASKS.md, one task at a time, in order.
- Each task goes on its own branch `search-vibe-<task-number>-<short-name>`, branched from search-vibe, with a PR into search-vibe. Never merge a PR yourself, and never push to main or search-vibe directly.
- When main changes, merge main into search-vibe through a PR, like a task. Never rebase or force-push search-vibe or a branch that has a PR: the dev team reviews the history later, and commits must keep their ids. PRs are merged with a merge commit only (squash and rebase are disabled in this repo).
- Before each task, check the open PRs in the upstream repo (globalise-huygens/globalise-research-portal) that touch the code the task changes, and build on them rather than duplicate them. Log what you found in DECISIONS.md.
