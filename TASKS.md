# Search for launch: task list

2 December 2026. Status: **approved by Lodewijk**, with his answers in "Decisions" at the end.
**Deadline: Monday 7 December 2026, end of business**: the last PR is merged by then.

This is the work list for building the portal search, following
[glob-portal-infomodel#122](https://github.com/globalise-huygens/glob-portal-infomodel/issues/122)
(the proposal in its comments is the spec) and the issues it links to. The tasks are done one at a
time, in order, by Claude. Lodewijk does not review code; he approves the acceptance criteria below
and tries each result in the browser.

**Setup change, 2 December (afternoon).** The dev team revised upstream PR #296: there is no
separate `search-vibe` package any more. The search is built directly in `packages/search` (and
wherever else a change belongs: `packages/searchfield`, `packages/router`, `packages/app`, …),
following the root `CLAUDE.md`. Task 1 was done in the old package and has been moved into
`packages/search` (see Task 1).

## How to work through this list

**Read before every task:** `CLAUDE.md` (the rules; it takes precedence over this file), this
file, `ARCHITECTURE.md` and `DECISIONS.md`, the issue(s) named in the task, and the code the task touches. The prototype in
`../globalise-search-prototype/unified/` (`proposal/`, `proposal2/`, `proposal3/`) is
*inspiration*, not the spec: it is neither perfect nor up to date. Where it and #122 differ, #122
wins. Take its behaviour and lessons (see its READMEs), not its code: code follows this repo.

**Check the live indexes at the start of every task.** The indexes at `https://search.globalise.nl`
(the same Elasticsearch the portal uses) are still being worked on, and new ones and new fields
keep appearing. At the start of each task, run `/_cat/indices?v`, `/_cat/aliases?v` and
`/<index>/_mapping` for the indexes the task touches, compare with the last snapshot in
`DECISIONS.md`, log what changed, and use what is new where it helps the task. Never rely on the
prototype's list of indexes or fields.

Snapshot of 2 December 2026 (non-empty indexes): `documents` (alias of
`annotated-documents.2026.11.05`, 337,817 docs), `persons` (alias of `persons.2026.11.04`; a newer
`persons.2026.11.06` exists), `person-objects` (728,921), `place-objects` (7,206), `ship-objects`
(23,388), `organisation-objects` (540) and `organization-objects` (270), `polity-objects` (277),
`thesaurus-objects` (9,336), `conversion-objects` (2,068), `autocomplete` (771,467). Empty:
`voyage-objects`, `occurrence-objects`. Ignore `3598` and `test`. Open points: which of the two
organisation indexes is current, and whether to use `persons` or `person-objects`. Find out from
the data and mappings, and log the choice.

**One task = one branch = one pull request.** Branch `search-vibe-<task-number>-<short-name>` from
`search-vibe`, small commits that each pass `pnpm build`, PR into `search-vibe`. Never merge.
Lodewijk merges `search-vibe` into `main` (which builds the image for the website) when a set of
tasks works together.

**Check open upstream PRs before every task.** The dev team works on the same code in
`globalise-huygens/globalise-research-portal`. Before a task, list the open PRs there that touch
the code the task changes (`gh pr list --repo globalise-huygens/globalise-research-portal`), read
the relevant ones, and build on them rather than duplicating them. On 2 December these were:
#281 and #282 (Jona: search query guide and inserting examples from it, relevant to task 9), #289
(Sebastiaan: applying selected query expansions to the query, tasks 3 and 4), #324 (translation
view, task 8), #327 (scrolling to a search hit, task 8). Log what was found in `DECISIONS.md`.

**Definition of done, for every task:**

1. All acceptance criteria of the task are met, and each one is covered by a test:
   - unit tests (Vitest, `*.spec.ts`) for parsing, compiling and other pure logic;
   - end-to-end tests (Playwright, in `packages/e2e`) for everything a user sees, run against
     the local dev server and the live index.
2. `pnpm build` passes (tests, typecheck, lint, app build), and the end-to-end tests pass.
3. Earlier tasks' end-to-end tests still pass. The search never shows a blank page or an
   uncaught error: errors in a query or a request are shown as a message.
4. A fresh session has run `/code-review` on the branch, and its findings are fixed or answered
   in the PR.
5. `ARCHITECTURE.md`, `MANUAL.md` and `DECISIONS.md` are updated. Every choice the spec leaves
   open is logged in `DECISIONS.md` with the reason.
6. The PR description lists each acceptance criterion with ✅ and the test that covers it, plus
   screenshots of what changed, and a short "How to try it" with 2–3 queries for Lodewijk.

**When something is unclear or blocked:** pick the simplest option that fits the spec, log it in
`DECISIONS.md` and in the PR, and go on. Changes in any package are allowed now, but keep each one
as small as the task needs, because the same code is changing upstream: every change there is a
possible merge conflict later.

**Where the task says "ask Lodewijk"**, stop and ask before building that part. Don't guess.

**Priorities.** Tasks are marked **[L]** launch-critical, **[S]** should have for launch, or
**[C]** if time allows. Prefer fewer features that work properly. A task that is **[L]** is not
done when half of it works.

**Data caveat.** The indexes are being reworked in parallel (preferred labels, facet fields,
object index fields). Code must not assume a field exists: when a field is missing or empty, the
feature hides itself (no empty facet, no broken card) and the gap is logged. When a needed field
appears, using it should be a change in one place (the field registry, task 3).

## Prerequisites

| # | What | Why |
| --- | --- | --- |
| P1 | ✅ `gh repo set-default globalise-huygens/globalise-research-portal-experimental` (done 2 Dec) | Otherwise PRs can end up in the upstream repo |
| P2 | ✅ Bring PR #296 (vibe setup) into the fork's `main`, create branch `search-vibe`. Revised version (no separate package, rules at the root) brought in on 2 Dec | The rules and the working branch |
| P3 | ✅ Bring PR #265 (indices untangled) into the fork's `main`, conflicts resolved (its 4 own commits cherry-picked onto current main) | `@globalise/search` gets an index abstraction (`indices/`) to build tabs on |
| P4 | Moved into task 6: in `@globalise/router`, allow a `tab` URL parameter, and facet keys per tab (`facetDefinitions.ts` now allows only `date`, `ead`, `profession`, `document_type`; other parameters are dropped) | Tabs and per-tab facets must be in the URL (tasks 6, 7) |
| P5 | ✅ Workflow rules for this fork added to the root `CLAUDE.md` | One PR per task, merges instead of rebases |
| P6 | ✅ `data/globalise.db` available locally (offset database); see `DECISIONS.md` (task 1) | Snippets and viewer highlights |

## Out of scope for launch

- Searching headers and margins separately (`header:( )`, `margin:( )`, `text:( )`): out of scope
  since the 24 Nov meeting, and not part of the search in any form (Lodewijk, 2 Dec): no fields, no
  message. `header:` is an unknown field like any other.
- Autocomplete on lexical terms.
- The inventory object card with static search (#156, first half).

---

## Task 1 [L] Baseline: the vibe page does what the current search does ✅

**Done** in PR #2 (merged 2 December), in the old `packages/search-vibe` package: error and empty
messages with "Try again", a fix for failed facet requests being cached, named facet buttons, the
kweepeer address, end-to-end tests and docs. After the setup change these improvements were moved
into `packages/search`, the tests into `packages/e2e` and the docs to the root, and the package
was removed (PR "Move task 1 into packages/search"). The text below is the original task.

Inputs: `packages/search` (all of it), `packages/app/src/SearchPage.tsx`, `packages/e2e`,
PR #265's `indices/` structure.

`SearchVibe` currently renders "Not implemented". Make it a working search page that is at least as
good as `@globalise/search` today, built from what that package exports (reuse components and
server functions where they are exported; copy into this package only what must change, and log
each copy in `ARCHITECTURE.md`).

Acceptance criteria:
- [ ] With `VITE_SEARCH_VIBE=true`, `/search` shows the search bar, result list, facets (archive,
      profession, document type, date) and query expansion, as on `/search` without the flag.
- [ ] The existing URL parameters keep working both ways: `q`, `sort`, `page` and the facet keys.
      Opening `/search?q=paard&document_type=…` shows the same results as the current search.
- [ ] The end-to-end test `searchToViewer` passes against the vibe page (copied into this package's
      e2e folder): searching `paard` and clicking the first snippet opens inventory 10962 at scan
      601 with the hit highlighted.
- [ ] `autoFocus` works (opening `/search#archive-search` focuses the bar).
- [ ] `ARCHITECTURE.md` describes the package layout, what is reused from which package, and the
      plan for tasks 2–8.

## Task 2 [L] The query language: parser and diagnostics

Inputs: #122 proposal sections 1.1–1.5 and 2.3, #62, `packages/searchfield/src/lucene/*` (grammar
and AST), prototype `proposal/query.js` (tokens, `field:*`, `IN`/`NOT IN`, `diagnose`, `readBack`).

A parser for the full syntax, producing an AST, with no UI and no Elasticsearch. Extend the
existing Lezer grammar and AST in `packages/searchfield` (generated with `@lezer/generator`,
already a dependency) so syntax highlighting can use the same
grammar in task 4. Keep the existing syntax working (`near(…)`, `containing(…)`,
`notcontaining(…)`, `@{type|id|label}` tokens), so old links keep working.

Acceptance criteria. Each query parses to the described structure (one unit test per row, at least):

| Query | Parses as |
| --- | --- |
| `peper` · `"prins eugenius"` · `peper nagelen` | term · phrase · AND of two terms (AND is the default) |
| `peper OR nagelen` · `peper NOT nagelen` · `(peper OR nagelen) AND Banda` | OR · AND with NOT · grouping |
| `slav*` · `*javaans*` · `j?cob` | wildcards at the end, at both ends, in the middle |
| `timmerman~1` · `"slaven Batavia"~5` | fuzzy with distance 1 · phrase with proximity 5 |
| `person:adriaan` · `person:"Hendrick Swaardecroon"` · `title:missive` | text-in-field pills |
| `ship:*` · `event:Payment` · `event:"Movement & transport"` | "any" pill · category pills |
| `@{person\|<id>\|Hendrick Swaardecroon}` | specific-object pill |
| `year:1680` · `year:1680-1690` | year and year range |
| `(place:Batavia event:Payment)~5` · `(slaa* OR slav* place:*javaans*)~5` | proximity group, with pills and alternatives |
| `batavia NOT IN place:*` · `batavia NOT IN place` | negated containment (both forms) |
| `occupation:koopman` · `ethnicity:…` | aliases of `profession:` and `identity:` |
| `translation:((pepper cloves)~5) place:Batavia` · `translation:*` | a translation part (#122 section 1.6) AND a pill · "has a translation" |

- [ ] Fields are not hard-coded in the grammar: the list of fields, their aliases and kinds comes
      from the field registry (task 3), so a new field needs no grammar change.
- [ ] `person:jan pietersz` parses as `person:jan` AND `pietersz` (only quotes or a picked
      suggestion keep spaces in a value; the autocomplete handles typing with spaces, task 5).
- [ ] Diagnostics with a position and a short message, never a silent fallback to plain text:
      unclosed bracket, unclosed quote, `NOT` inside `( … )~N`, `~N` on a group with nothing to
      be near, an unknown field (searched as plain text, with a notice: "`foo:` is not a field;
      searched as text"), and pills, "any …" or `NOT IN` inside `translation:( … )` (the
      translation isn't annotated). A comma or a single slash between words is ignored, with a
      notice (Lodewijk, 2 Dec).
- [ ] A query string survives parse → print → parse unchanged (round trip), so the URL `q` stays
      stable.

## Task 3 [L] Field registry and the Documents query

Inputs: #122 sections 1.2–1.4 and 4, #148 (field names), `packages/search/src/elasticsearch/parseQuery.server.ts`
and `annotationTypeFields.ts`, prototype `unified/README.md` ("How the indexed fields are used",
"How pills become queries", "Good to know") and `proposal/query.js`.

1. **A field registry** (one data file): per field its name, aliases, label, kind (object,
   property, annotation category, concept, document metadata), the tabs it applies to, and per index
   how it is searched. Used by the parser, the compiler, the autocomplete, the `+` menu and the
   tab counts.
2. **A compiler** from the task 2 AST to an Elasticsearch query on the `documents` index
   (`annotatedText` and the metadata fields), on the server (`createServerFn`, as now).

How each kind of pill finds documents (log any deviation in `DECISIONS.md`):
- Specific place: its id token in `annotatedText` (`placeId:…`). Persons, ships, organisations and
  polities have no ids in the text: match every recorded spelling of the record, inside an
  annotation of that type.
- Any: the annotation type token (`type:Place`), or the category for events (#149).
- Text in a field: the words inside an annotation of that type (`intervals` with `overlapping`).
- Concepts (`profession:`, `status:`, `identity:`, `concept:`, `doctype:`): the concept and all
  narrower concepts, through the `…IdPaths` fields where they exist.
- `polity:X`: place annotations matching any of X's names (all appellations), and the bar says
  so: "Polities aren't tagged in the text; showing place mentions matching the names of X."
- `NOT IN`: `intervals` with `not_overlapping`.
- Metadata: `title:`, `year:`, `doctype:`, `archive:`, `inventory:`, `settlement:`.
- `translation:( … )`: word searches on the English translation field (English analyzer, no query
  expansion); `translation:*`: documents that have a translation. The translations will be in the
  index (Lodewijk, 2 Dec) but are not there on 2 Dec: build and unit-test the compiler against the
  field name agreed with the indexing work (check the mapping; if there's no field yet, log the
  assumed name in one place in the registry), and switch on the live tests once the field appears.

Acceptance criteria:
- [ ] Each query from the table in task 2 compiles to Elasticsearch JSON (snapshot tests).
- [ ] Against the live index (end-to-end or integration test), each worked example from #122
      section 4 that does not use regions returns documents, and in the first results the marked
      words fit the query:
      `(place:Batavia event:Payment)~5 year:1680-1690`, `batavia NOT IN place:*` (no marked
      *batavia* inside a place annotation), `person:"Hendrick Swaardecroon"`,
      `profession:"Military occupations"` (also finds documents tagged with a narrower occupation),
      `doctype:letter settlement:Ternate slav*`.
- [ ] `peper NOT nagelen` returns no document whose text contains *nagelen*; `peper nagelen`
      returns only documents with both.
- [ ] `*javaans*` returns results within 10 s, or shows "This wildcard is too broad to search
      quickly; add more letters" instead of timing out. Log the timing in `DECISIONS.md`.
- [ ] Query expansion (#97) still applies to plain words and phrases, not to pills, wildcards,
      fuzzy terms or either side of `NOT IN` (as in prototype `proposal2`).
- [ ] The facets and date filter apply on top of the query (the date filter is a TODO in
      `elastic.server.ts` today: implement it).
- [ ] When the translation field exists: `translation:((pepper cloves)~5) place:Batavia` returns
      documents with *pepper* and *cloves* near each other in the translation and Batavia tagged
      as a place in the original; `translation:* place:Batavia` returns only translated documents.
      Until then, a `translation:` query shows "Translations are not searchable yet" instead of
      failing.

## Task 4 [L] The search bar

Inputs: #122 section 2.3, #62, `packages/searchfield` (CodeMirror setup, entity tokens, history),
`packages/search/src/SearchField.tsx`, prototype `proposal/editor.js`.

A CodeMirror bar built on the same CodeMirror and Lezer packages that are already dependencies.
Extend `packages/searchfield` and `packages/search/src/SearchField.tsx`. No new dependencies.

Acceptance criteria:
- [ ] Syntax highlighting: words, operators, phrases, fields, pills, wildcards and fuzzy/proximity
      markers each look different (colours from `@globalise/design`).
- [ ] Pills are shown as atomic tokens with the icon of their type (as entity tokens are now):
      Backspace removes a whole pill; the cursor cannot land inside one.
- [ ] A faint *and* between terms and *near* inside `( … )~N` that is not part of the text: it
      can't be selected or deleted and is not copied.
- [ ] Diagnostics from task 2 are shown under the bar with the problem underlined in the bar, and
      the search is not run until the error is fixed (the previous results stay).
- [ ] Undo, redo and clear buttons work (keyboard shortcuts too); Enter searches; the URL `q` is
      updated and the back button restores the previous query.
- [ ] Pasting a query with pills (`@{…}` text) shows the pills.
- [ ] Works with keyboard only and with a screen reader label on the bar.

## Task 5 [L] Autocomplete

Inputs: #122 section 2.1, #123, #99, `packages/search/src/elasticsearch/autocomplete.server.ts`,
prototype `proposal/suggest.js`, `concepts.js`, `labels.js`.

Acceptance criteria:
- [ ] Typing `swaard` shows, grouped by type: "Search for the word *swaard*", then Persons (with
      *Hendrick Swaardecroon* and the number of documents), "Any person whose name contains
      *swaard*", and other types that match. Groups without matches are left out.
- [ ] Sources: persons, places, ships, organisations, polities, thesaurus concepts (including
      concepts not annotated anywhere, marked as such), and document titles.
- [ ] Each suggestion shows its preferred label (see the data caveat; until the index marks the
      preferred label, use the same fallback as the prototype, log it). Concepts show the English
      label with the Dutch alongside.
- [ ] Typing `person`, `ship` or `betaling` also offers "Any person", "Any ship", "Event: Payment".
      Under Person: by name, occupation, status, ethno-religious appellation (#123).
- [ ] After a prefix (`person:`, `concept:`, `event:`) only that field's suggestions appear.
- [ ] **Hierarchy for concepts and events.** Thesaurus concepts (occupations, statuses,
      identities, document types, `concept:`) and events (the categories and types from #149)
      show where they sit in the hierarchy, so users can go a level up or down and search for
      that instead:
  - each concept or event suggestion shows its broader concept(s) (the path to the top, e.g.
    *Military occupations › Officers › kapitein*), and has a way to open its narrower ones;
  - below the matches, the broader concepts of the best match and its narrower concepts are
    offered as suggestions of their own, each with its document count, and picking one makes a
    pill for that level (a broader concept also finds everything below it, task 3);
  - this works by keyboard (e.g. ← to go up a level, → to open narrower ones), and with a mouse;
  - for events: typing `betaling` offers *Event: Payment* and its category (#149), and an event
    category offers its event types;
  - the hierarchy comes from the thesaurus index (and the event categories from #149), not
    hard-coded. A concept with several broader concepts shows each path.
- [ ] Concept and event suggestions whose count is 0 for documents and persons are left out,
      except under `concept:` (the Concepts tab can still find them), where they are marked
      *thesaurus only*.
- [ ] Spaces: `hendrick swaa` keeps narrowing to *Hendrick Swaardecroon* while there are
      suggestions. Enter, Tab or a click makes a pill. Escape, or a space when nothing matches any
      more, ends the value and the words count as plain words.
- [ ] Suggestions appear within 500 ms of typing stopping (debounced; slow requests are cancelled,
      not shown out of order). Works with `ë` and other accented letters.

## Task 6 [L] Tabs per object type

Inputs: #141, #158 (design: segmented buttons, result lists in the screenshots of 30 Nov), #159
(what each result shows), #160, #122 section 3, PR #265's `indices/`,
`packages/object-card` (`CatalogView.tsx`). Also read the dev team's draft plan for multiple
indexes: `git show cf62fbd1:multi-index-search-plan.md` (committed to #296 and removed again; a
draft, but it has useful findings: the person ids in `annotatedText` (`personId:<uuid>`) don't
match the Persons index (`Person_100901`); `titles` in Persons is a `keyword` field, so names need
a case-insensitive wildcard query; one `_msearch` for all counts; a `tab` URL parameter; facet
parameters prefixed per tab, e.g. `persons.profession`, with `date` shared). Where it and this task
differ, this task wins; log the differences.

First make the router change (P4): allow `tab` and the per-tab facet parameters in
`@globalise/router`, keeping the current parameters working.

**Ask Lodewijk** for the list of fields per result type (#159) at the start of this task. He will
supply it. Build the tabs, counts and URL handling first, and the result lists once the list is in.

Tabs: Documents, Persons, Places, Ships, Organisations, Polities & rulers, Concepts, and
Conversions (`conversion-objects` has data). A tab whose index is empty (Voyages on 2 Dec) is not
shown. The list of tabs comes from the field registry.

Acceptance criteria:
- [ ] One query runs against all tabs; each tab shows its count. Counts come from one request
      (`_msearch`) and appear together, not one by one.
- [ ] A tab where the query can't apply (e.g. `doctype:letter` on Ships) shows "–" with an
      explanation on hover, not 0.
- [ ] The tab is in the URL; switching tabs keeps the query; back and forward work.
- [ ] Searching from the bar or homepage opens Documents. `/search?tab=ships` (the Explore
      tiles, #129) opens Ships.
- [ ] Each tab has a result list with the fields from #159, laid out as in #158; clicking a
      person, place, ship, organisation, polity or concept opens its object card; a document opens
      the viewer (as now).
- [ ] Empty tab: a short message, not a blank area. Loading: a placeholder. Paging or infinite
      scroll as on the Documents list now.
- [ ] `person:"Hendrick Swaardecroon"` opens on Documents, and the Persons tab shows (1) with his
      record.
- [ ] `concept:binna` shows the concept on the Concepts tab with its definition, and 0 documents.
- [ ] Usable on a phone-width screen (tabs scroll or wrap; no horizontal page scroll).

## Task 7 [L] Facets per tab

Inputs: #148 (facets and fields per tab), #122 section 3, #66 (date histogram), #156, the existing
`Facets.tsx`, `HierarchyFacet.tsx`, `RangeFacet.tsx`. 

Acceptance criteria:
- [ ] Each tab shows the facets from #148 whose fields are filled in the live index; the rest are
      hidden and listed in `DECISIONS.md` (to switch on when the reindex lands).
- [ ] Facet counts reflect the query plus the other active facets; within a facet values are
      OR'ed, between facets AND'ed.
- [ ] Facet selections are remembered per tab; the chip row shows only the active tab's. The date
      range carries over to every tab.
- [ ] The date filter actually filters (today it doesn't), on every tab that has dates.
- [ ] Every facet value has an "add to search" action that turns it into a pill in the bar
      (`doctype:…`, `status:"…"`), removes the facet selection, and searches again.
- [ ] Facets that hold ids (place, ruler, owner) show labels, not ids.
- [ ] Concepts tab: hierarchical concept scheme facet (#156).
- [ ] One search field at the top of the facet bar searches the values of all facets of the open
      tab at once (the design of #158 has it as "Search the properties"). Added on 3 December, at
      Lodewijk's request.

## Task 8 [L] Snippets, highlights and the viewer

Inputs: #93, #117, `packages/search/src/elasticsearch/highlightDocument.server.ts` and the offset
helpers, `packages/app/src/ManifestPage.tsx`, `getManifestSearchState`.

The viewer (`ManifestPage`) highlights hits with `getManifestSearchState` and the documents query
from `packages/search`. Make sure it uses the new parser and compiler from tasks 2 and 3, so every
query that works in the search also highlights in the viewer. Check upstream PRs #324 (translation
view) and #327 (scrolling to a hit) first.

Acceptance criteria:
- [ ] Document results show snippets with all matching words marked, also for pills,
      wildcards, proximity and expanded variants; annotations in snippets keep their colours.
- [ ] Translation hits (once the field exists, task 3) are shown as separate snippets labelled
      "English translation · scan N", before the original's snippets when the query has a
      `translation:` part (#122 section 1.6, "Which snippets a result shows"). Clicking one opens
      the viewer at that scan with the translation pane open.
- [ ] Clicking a snippet opens the viewer at that scan with the hit highlighted, for every query
      in the task 2 table.
- [ ] The viewer never shows an error page because of a query coming from the search.

## Task 9 [L] The `+` menu: query builder and search help

Inputs: #122 section 2.2, #143, #124, prototype `proposal2/` and `proposal3/` (menu and
`guide.html`; try them: the menu is interactive).

The `+` menu is the query builder: users can build a complete query from it without knowing the
syntax, and see the syntax appear in the bar as they go.

Acceptance criteria:
- [ ] A `+` button at the start of the bar opens a menu with everything one can search with:
      Match, Combine, Documents, Mentions (persons and their properties, places, ships,
      organisations, polities & rulers, events, concepts), and `translation:( … )`.
- [ ] Generated from the field registry: adding a field to the registry adds it to the menu.
- [ ] Choosing an item inserts its template at the cursor, puts the cursor where the value goes,
      and opens the autocomplete (with the hierarchy from task 5 for concepts and events).
- [ ] Operators work on what is there: with text selected, "within N words" wraps the selection
      in `( … )~5` with the number selected for editing; "not as a …" adds `NOT IN <field>`
      after it; `NOT`, `OR` and `( )` wrap or join the selection. With nothing selected, the
      template is inserted with the cursor inside.
- [ ] A query built only by clicking in the menu and picking suggestions is valid and runs: an
      end-to-end test builds `(place:Batavia event:Payment)~5 year:1680-1690` this way.
- [ ] Each item has a one-line explanation and an example that can be run with one click.
- [ ] An ⓘ link opens the search guide (`MANUAL.md` content as a page, or a link to the content
      page from #124).
- [ ] Keyboard: arrows, Enter, Escape.

## Task 10 [S] Plain-language reading of the query

Inputs: #122 section 2.3, prototype `readBack`.

Acceptance criteria:
- [ ] Under the bar, one line reads the query back, e.g. `(place:Batavia event:Payment)~5
      year:1680-1690` → "Documents with Batavia (as a place) within 5 words of a payment, from
      1680–1690".
- [ ] Unit tests for every query in the task 2 table.

## Task 11 [C] Editing pills and improving their design

Inputs: #122 section 2.1 (last point).

Acceptance criteria:
- [ ] Clicking a pill shows a small card: what it refers to (label, type, a line of detail, link
      to the object card) and buttons to switch between *this specific record* and *any …
      containing this text*, and to remove it.
- [ ] Pill size fits the text inside; text in a pill never spills over one line (so everything on one line), font weight and size similar to text outside pills.

## Task 12 [L] Hardening and the user guide

Done last, and again whenever time is left over.

Acceptance criteria:
- [ ] One end-to-end test per worked example in #122 section 4 (except regions), all passing.
- [ ] No request takes more than 10 s without a message; failed requests show a retry message.
- [ ] Lighthouse accessibility score ≥ 90 on `/search?q=batavia`.
- [ ] Mobile: search, tabs, facets (as a panel behind a Filters button) and results usable at 390px.
- [ ] `MANUAL.md` is a complete user guide to the syntax with examples (input for #124 and the
      "Searching" content page).
- [ ] Code cleaned up: no dead code, no TODOs without a note in `DECISIONS.md`, `ARCHITECTURE.md`
      matches the code.
- [ ] Code properly commented: short comments included to facilitate manual review.
- [ ] 2 rounds of adversarial code reviews ran using an independent subagent, which focus on unnecessary complexity, duplicated functionality, architectural inconsistencies, unhandled edge cases, insufficient test coverage and changes outside the requested scope. Identified issues addressed between review rounds.

---

## Decisions (Lodewijk, 2 December 2026)

1. **Result fields per object type (#159):** Lodewijk supplies the list when task 6 needs it. Ask.
2. **Router change (P4):** Claude may make it; since the setup change it is part of task 6.
3. **Translations:** will be in the index. In scope (tasks 2, 3, 8, 9).
4. **Tab label:** "Polities & rulers".
5. **Deadline:** last PR merged on **Monday 7 December 2026, end of business**. Work in task
   order; when time runs short, finish the current [L] task properly rather than starting the
   next one.
6. **Merging back upstream:** not for now; maybe later, after a thorough code review. Since the
   setup change (afternoon of 2 December) the work happens in `packages/search` itself, so a later
   merge is a normal merge. Keep changes to shared code small and well described.
7. **Query builder:** the interactive `+` menu is in scope and launch-critical (task 9).
8. **The prototype** is inspiration, not the spec; the live indexes are checked at the start of
   every task.
