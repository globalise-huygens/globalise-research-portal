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
   `page`, `size`, the open `tab`, the facet keys `date`, `ead` and `document_type`, and the
   facets of the other tabs (`persons.occupation`). See "The tabs" and "The facets" below.
2. **State.** `Search` gives these to `FacetedSearch` (`@knaw-huc/faceted-search-react`) as the
   search state (`url/searchUrlParams.ts`), and writes every change of the state back to the url:
   a new query as a new entry in the browser history, anything else in place of the current entry.
3. **Query.** `utils/getSearchState.ts` parses `q` into a query tree with the parser of
   `@knaw-huc/searchfield` (`packages/searchfield`), with the fields of the field registry
   (`fields/fieldRegistry.ts`). See "The query language" below.
4. **Spelling variants.** `queryExpansion/TermSelectionProvider.tsx` asks kweepeer for the variants
   of the plain words of the query (`getExpandableTerms`, `fetchQueryExpansion`; of the first
   fifty of them, `maxExpandedTerms`, which is as many as the server takes), and
   keeps which of them are selected. The components get the query, the facets and the selected
   variants together from `utils/useGlobaliseSearchState.ts`, which is undefined until the variants
   are there, so that a search runs once. The facets keep the search before in the meantime
   (`useLatestGlobaliseSearchState`). When kweepeer does not answer, the words are searched as
   written and the page says so; that answer is not kept.
   A query with an error has no search state at all (`useCanBeSearched` inside the hooks), so
   nothing on the page searches it: not the results, the tabs or a facet.
5. **Messages.** `indices/documents/queryMessages.ts` reads from the registry what can't be
   searched (an error, with its place in the query) and what is searched in another way than it
   reads (a notice above the results). The search bar shows these errors with those of the parser
   and holds the search back (see "The search bar"). A query with an error that comes from the url
   is not searched either (`utils/getQueryErrors.ts`, in `Results.tsx`).
6. **Requests.** `queries/*` are the TanStack Query options, one per request. They call the server
   functions in `elasticsearch/*.server.ts` (`createServerFn`), which run on the server.
7. **Elasticsearch.** A server function looks up the index of the open tab in `indices/`. The
   index compiles the query tree to an Elasticsearch query (see "The documents query" and "The
   tabs" below);
   `elasticsearch/elastic.server.ts` adds the filters of the selected facet values
   (`elasticsearch/facetFilters.ts`), and the function queries `https://search.globalise.nl`.
   Elasticsearch stops a search after eight seconds, and the page stops waiting for any request
   after ten, each with a message: see "Requests: the time limit and failures" below.
8. **Results.** The server function asks for one page of results, in the order of the url
   (`indices/sorts.ts`), with the number of results. The index maps a hit to a result
   (`indices/documents/toResult.ts`, `indices/records/toResult.ts`); what a record names by an id
   is shown by its label, looked up once for the page (`elasticsearch/findLabels.ts`). See "The
   result list" below. The snippets of a document are shown by `Mention`, which links to the
   viewer. The viewer asks `highlightDocument.server.ts` for the hits of the same query in one
   document, with every spelling variant. See "Snippets and the viewer" below.

## Package layout

```text
packages/search/src/
  index.ts                  exports: Search, getSearchState, getManifestSearchState,
                            highlightDocumentQueryOptions, getOpenedSearchHref
  Search.tsx                url ↔ search state, wraps the page in FacetedSearch
  Layout.tsx                the page: the search bar over the full width, what is said about
                            the query, the tabs, and under them the filters next to the results
                            (see "The frame of the page")
  FilterPanel.tsx           the panel of the filters of the open tab: its heading, its search
                            field and the facets; on a phone a panel that comes in from the left
  Hint.tsx                  a tooltip in the look of the viewer for what is no control
  Segmented.module.css      the look of a group of buttons of which one is chosen (the tabs,
                            the order, the size of a page)
  SearchField.tsx           search bar (CodeMirror, from @knaw-huc/searchfield) with its buttons:
                            gives the bar the registry, the colours and the pill icons
  PillCard.tsx              the card of a pill that is clicked: its record, and the two ways to
                            search it (see "The search bar")
  queryBuilder/             the + menu of the bar (see "The + menu"): its items, made from the
                            field registry (menu.ts), and the menu itself (QueryBuilder.tsx)
  QueryReading.tsx          the query of the bar in a sentence, under the bar (see "The reading of
                            the query")
  QueryProblems.tsx         the problems of the query in the bar, under the bar
  Selection.tsx             chips of the selected filters of the open tab, with their labels
  FacetSearch.tsx           the search field above the facets
  Facets.tsx                the facets of the open tab (see "The facets")
    Facet.tsx               the collapsible frame of a facet, with an error message
    HierarchyFacet.tsx      a tree of values of the documents (archive, document type)
    ListFacet.tsx           a list of values of the records, each with what is below it when
                            the values are in a hierarchy (places, concepts)
    FacetTree.tsx           the rows of both: checkbox, count, "add to search"
    RangeFacet.tsx          a period of years with a histogram (date)
    Histogram.tsx
    NoFacetValues.tsx       in place of the values of a facet that has none
    ResultsGlobe.tsx        the places of the results on a globe, with the card of a place
    RecordPreview.tsx, recordCard.tsx
                            the card of a record, when the pointer is on a value of a facet
  SettlementPreview.tsx     the settlement of a document in its line of the result list, as a
                            place of the viewer's sidebar (`EntityTag`), with the card of that
                            place: the place is read from `places/settlementPlaces.ts`
  ResultsHeader.tsx         what is said about how the documents are searched
  ResultTabs.tsx            the tabs with their counts; the filters and the results of the open
                            tab are inside its panel
  Results.tsx               a page of the result list of the open tab
    ResultsBar.tsx          which results are shown, and the order to pick: three buttons, of
                            which those for the date and the inventory number turn the order
                            when pressed again (`TwoWayToggle`)
    Result.tsx              a row: date, title, one more line
    Pagination.tsx          the pages, with the browser of the viewer's scans
                            (`@globalise/manifest/navigation`), and how many results a page has
    Mention.tsx             snippet, links to the viewer
  RequestErrorBoundary.tsx  shows a failed request as a message with "Try again", in place
    RequestError.tsx        the message
  queryExpansion/           the line "Also searching variants of …" and its list (QueryExpansion.tsx);
                            spelling variants of the plain words (kweepeer.globalise.nl), and which
                            are selected
  suggestions/              the suggestions of the search bar (see "Suggestions")
  queries/                  TanStack Query options, one per request; withinTimeLimit, which is
                            around each of them (see "Requests: the time limit and failures")
  elasticsearch/            server functions and what they share, including the highlighting
                            for the viewer (highlightDocument.server.ts and its offset helpers)
  indices/                  per tab: Elasticsearch index, query compiler, facets, result
    documents/              compileQuery, queryMessages (see "The documents query"); readQuery (see
                            "The reading of the query"); snippets and snippetLink (see "Snippets
                            and the viewer")
    records/                the tabs with records: one compiler and result for all (see "The tabs")
    resolveQuery.server.ts  looks up what the pills refer to, for the search of a tab
    pills.ts, resolvedQuery.ts, queryParts.ts
                            what the compilers share
  fields/                   the field registry: the fields of the query language, how each tab
                            searches them (parseSearchQuery.ts reads a query with them), how
                            their pills look (pillPresentation.ts) and what
                            the card of a pill offers (pillChoices.ts); the tabs (tabs.ts) and
                            their facets (facets.ts); the annotation types, event types and
                            categories
  queryLog/                 the log of the searches that are run (see "The query log")
  openedResult/             the result that was opened last, and the way back to it (see "The
                            way back from the viewer")
  url/                      url parameters ↔ search state
  utils/                    getSearchState, useGlobaliseSearchState, getManifestSearchState,
                            getQueryErrors, useActiveIndex (the open tab), tabFacets, shownTabs,
                            useResultPage and pages (the page, its size and the order),
                            useAddToSearch and addToQuery ("add to search"), useDebounced
```

## The query language

The parser is in `packages/searchfield/src/lucene/` (task 2), so the search bar highlights with the
same grammar (task 4, see "The search bar").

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
                            translation:( … ), both sides of NOT IN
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
- **What the search server would refuse is an error in the bar**: a word that differs more than
  two letters (`~3`), a distance or a boost above 1000. A `-` or `+` before a word, and a regular
  expression between two words (`12/3/1700`), are searched with a notice. So is `or`, `and` or
  `not` in small letters where the operator would stand: it is a word, and the notice says so.

## The search bar

The bar is the CodeMirror editor of `packages/searchfield` (task 4). `packages/search/src/SearchField.tsx`
configures it: the field registry as `fields`, the errors of the registry as `validate`, class names
with the colours of `@globalise/design`, and the icon and colour of a pill.

```text
packages/searchfield/src/
  SearchField.ts            the editor: extensions, keys, theme; search(), setQuery(), undo(),
                            edit(), replace(), …
  queryEdits.ts             what a query builder writes: an edit and the selection → a change
  SearchFieldConfig.ts      its options
  react.tsx                 the React component; follows the `query` it is given
  lucene/LuceneLanguageSupport.ts
                            the grammar as a CodeMirror language, with a highlight tag per node;
                            marks escapes and wildcards, which are inside a token
  createEntitiesPlugin.ts   pills: a picked suggestion `@{type|id|label}` as one atomic widget,
                            which reports a click or Alt+↓ next to it (`token.onOpen`)
  implicitOperators.ts      the faint "and" and "near": widgets where two terms follow each other
  diagnostics.ts            the problems of the query: underlines, and when a problem is shown
```

- **Highlighting** comes from the syntax tree of the grammar: a word is `literal`, a phrase
  `string`, operators `operatorKeyword`, a field name `propertyName`, `~N` and `^N` `modifier`.
  Wildcards are part of the word token, so `LuceneLanguageSupport` marks them inside the word, as
  it does escapes. The class per tag comes from the theme that `SearchField.tsx` passes.
- **Pills** are the `@{…}` tokens in the text, each replaced by a widget and an atomic range, so
  the cursor and Backspace treat a pill as one character. The field registry says how a field is
  shown (`shownAs`, an entity type of `@globalise/design`); `fields/pillPresentation.ts` turns that
  into an icon and a colour. A typed `person:adriaan` stays text. A pill has the letters of
  the text around it and is one line: `white-space: nowrap`, and its label is an element of its
  own that is cut off with "…" when the pill would be wider than the line. For that the text of
  the bar is never wider than the bar (`min-width: 0` on the content of the editor).
- **The card of a pill** (task 11). The editor only reports that a pill is opened: by a click,
  or by Alt+↓ with the cursor next to it (`token.onOpen`, with the pill, its place in the text
  and where it is on the screen), and writes a text in place of a part of the query
  (`replace`, one step to undo). `SearchField.tsx` keeps which pill is open and shows
  `PillCard.tsx`: a popover of `react-aria-components` under the bar, at the place of the pill.
  `fields/pillChoices.ts` reads from the field registry what the card says and offers: the label
  of the field, the address of the record or concept (for a field whose suggestions are records
  or concepts), and the two texts, the pill itself and `field:"label"`; a text gets a space
  where it would run into the word next to the pill (`toSeparateTerm`). The record is drawn by
  `EntityPreviewCard` from `toRecordCard`, as the cards of the facet values are, with plain links
  for what the record names: the popover takes every click while it is open, so a second card
  could not be used. The card has no way to remove the pill: its ✕ does that. A choice of the
  card is written in the bar and the card stays open, with
  the place of what it wrote; the card closes when the text of the bar changes by anything else
  (the back button). Closing gives the bar the focus when the card wrote something or was
  opened from the bar; a card that was only looked at leaves the focus where it was.
- **The faint operators** are read from the syntax tree: wherever a `Query` or a `Group` has two
  expressions after each other, before the second of them. A group with a proximity gets "near", the rest the default
  operator. They are widgets, so they are not in the text.
- **Problems.** `getQuery` gives the diagnostics of the parser; `validate` adds the errors of the
  registry. A state field holds the ones that are shown: all of them at the start, on Enter and
  600 ms after the last key; in between only those that were shown already (the same message, or
  the same place in the text), so a solved problem goes at once and a new one waits. A long query
  is read by the editor in steps; until its syntax tree is whole, the query is read from its text. They are underlined in the bar and reported with `onUpdate`,
  which `Layout.tsx` shows in `QueryProblems`. `search()` does not call `onSearch` when there is an
  error.
- **The page and the bar.** The bar follows the `query` of the page (`setQuery`), for the back
  button. The query that the bar searched itself is left alone when it comes back from the page,
  because the user may have typed on. A space around the query is no difference: the page trims.
- **Escape** has a key binding before those of the autocompletion, which would take the key while
  suggestions are being looked up. Before it clears the bar, the page is asked whether it has
  something of the bar to close (`onEscape`): the + menu.

## Suggestions

While a query is typed, the bar lists what the reference data knows for it (task 5). Three parts
work together:

```text
packages/searchfield/src/
  typing.ts                 what is being typed at the cursor: words, the value after `field:`,
                            or the field after `NOT IN`
  suggestions.ts            the list (CodeMirror autocompletion): asks `autocomplete.suggest`,
                            shows the answer, picks, and opens a level with → ← or a button
packages/search/src/suggestions/
  toSuggestions.ts          browser: the list for what is typed, from the registry (fields, "any")
                            and the answer of the server; what to ask the server
  suggestionTypes.ts        the request and the answer
  suggest.server.ts         the server function
  findSuggestions.server.ts which lookups a request needs: one field, every kind, or a hierarchy
  recordSuggestions.server.ts
                            persons, places, ships, organisations, polities: by name
  conceptSuggestions.server.ts
                            thesaurus concepts, with counts, paths and what is above and below
  eventSuggestions.ts       event types and categories, from fields/annotationTypes.ts
  documentSuggestions.server.ts
                            document titles, and values of a field of the documents
  countDocuments.server.ts  how many documents a pill finds, many pills in one request
  dutchLabels.server.ts     the Dutch label of a concept, from its record
  nameQuery.ts, matchScore.ts, pillText.ts
                            the query for a name; how well a name fits the text; a pill or field
                            as query text
```

- **Where the suggestions of a field come from** is in the field registry (`suggest`): the records
  of a reference index, thesaurus concepts with the path fields they sit in, the events, the
  titles, or the values of a field. A field without `suggest` has none. For words without a field
  the server asks every field that suggests records, events or titles, and the `concept` field.
- **Names** are found on `title`, which holds every spelling: the text can start any word of a
  name (a `prefix` query), and more words must follow each other (`match_phrase_prefix`, with room
  for 10,000 words that start with the last one; with its usual 50 it only sees the first words of
  the alphabet). The index has no number of documents per record, so the records that the
  reference data knows most about are counted (12 for words, 30 after a field; by the levels of
  their places in `place.tree`, and their dates), and the most found of those are shown.
- **Counts** are real: `countDocuments` writes each candidate as a pill, compiles it with the
  compiler of the search and counts all of them in one `_msearch`. The names of a record are
  handed to it, so that they are not looked up again per pill. Counts and labels are kept for an
  hour (`elasticsearch/timedCache.ts`); a search that failed inside the `_msearch` is a failure,
  not a count of 0.
- **The hierarchy of concepts** is read from the ways to concepts in the documents and in the
  persons (`professionIdPaths.tree` of the documents; `personOccupation.tree`, `personStatus.tree`
  and `personIdentity.tree` of `person-objects`), with a terms aggregation that includes the ways
  ending in a concept or one step below it. So a suggestion is a concept that a document or a
  person has. The documents name a concept by its id alone, the persons with `thesaurus:` before
  it; the ways are read without it. The persons of a concept are counted in `person-objects`.
  The labels of the concepts on a way come from the thesaurus index, the Dutch label from the
  record of the concept (the address the concept card uses), without holding up the answer for it.
- **The editor knows nothing of this**: it gives `suggest` what is being typed and the key of what
  was opened, and gets `Suggestion`s back, each with a label, a detail, a note, a section, what
  picking it does (search, write a text, write a pill) and the keys to open what is below and
  above it.
- **A tree** is a list of suggestions that each say how deep they sit (`depth`) and which of
  them the tree is around (`isCurrent`); the editor draws an indent per level and marks that
  one, and says both in words for a screen reader. `toTreeOptions` (`toSuggestions.ts`) makes
  it from the hierarchy of the server: the paths of a concept or event as one tree, each line
  under the one it sits in and its own path last, then itself, and what is below it a level
  deeper. It is
  the whole list of what was opened, and it follows the matches of a value that is typed.
- **Enter still searches**: the first suggestion is always the query as it is typed, also after a
  field without a value yet, and picking it runs the search.
- **Typing on** stops the wait for a lookup and cancels its request in the browser; the editor
  never shows an answer for an earlier text. The server finishes a lookup that it started, and
  keeps the counts.
- **What can be opened** is checked: the id of a concept, an event category or an event type. A
  picked suggestion of an opened list replaces the text that the list it was opened from was for.
- **After `NOT IN`** the list is the kinds of annotation of the text (`getAnnotationFields` of
  the registry): a person, a place, an event. That list needs no request.

## The + menu

The + at the start of the bar opens the query builder (task 9; glob-portal-infomodel#122,
section 2.2): everything one can search with, to click a query together.

```text
packages/search/src/
  fields/fieldRegistry.ts   per field its `explanation` and `example`, `earlier` for the fields of
                            the earlier query language, and `partOf` for a field that belongs to
                            a thing (`profession:` to `person:`)
  queryBuilder/
    menu.ts                 the rows of the menu: how words match and how terms combine (a list),
                            the mentions per thing with their fields, ways and trees, and the
                            fields of the documents
    QueryBuilder.tsx        the menu: the rows, the second level of the thing that is clicked,
                            and a line about the item under the pointer or with the focus
    ValueTree.tsx           the values of a field as a tree to pick from: the events, the concepts
    lines.ts                the item above or below another one, for ↑ and ↓
  SearchField.tsx           the + button
  Layout.tsx                whether the menu is open; gives it the editor of the bar
packages/searchfield/src/
  queryEdits.ts             an edit (a field, a whole term, a text around the selection, a text
                            after it, an operator between its terms) → a change of the text and
                            the cursor
  SearchField.ts            `edit()` applies one, as a step of undo, and asks for suggestions
                            where a value is to be picked; `searchFor()` searches an example
```

- **The menu is data.** An item (`MenuItem`) is its label, its explanation, its example and
  what it writes (`QueryEdit`). `getMenu` makes the rows from the registry, in its order, so a
  field that is added there is in the menu.
- **The mentions are listed per thing**, as #122 draws the menu. A field of a kind that is
  tagged in the text is a thing (Person), unless the registry says that it belongs to another
  (`partOf`): then it is in the second level of that thing (`fields`). A thing writes its own
  field. The registry also gives a field its ways of searching (`ways`: a known record, any of
  the kind, a word in the mentions) and says whether its values are a hierarchy (`hasTree`).
- **The second level** is state of `QueryBuilder.tsx`: the thing and the field that were
  clicked. It is under the groups, so the groups do not move when it opens, and it opens on a
  click, not under the pointer, so the results under the menu do not jump.
- **The tree** (`ValueTree.tsx`) shows the suggestions of the field: the top is what the
  suggestions give for a field without a value, a level below a value is what they give when
  that value is opened (`suggestQueryOptions`, the same requests as the search bar makes). So
  the tree has what the suggestions have, counted in the same way, and nothing is fetched
  before it is opened. A value is written as the suggestions write it: an event as
  `event:Payment`, a concept as a pill. A field with a tree does not open the list of
  suggestions when it is clicked (`picksElsewhere`): the tree is where its value is picked.
  The types of a category of events come in two kinds, the dynamic events first and after a
  line the static ones (`isState` in `fields/annotationTypes.ts`, which the suggestions pass on).
- **What an item writes is decided in the editor package**, by `toQueryChange`: a function of
  the edit, the text and the selection, which reads the syntax tree of the text for where a
  word ends, where brackets are, and which terms of a selection follow each other. So the
  rules are tested without a browser. A field that is about the whole document goes after the
  `( … )~N` that the cursor is in: the kinds of the fields say which those are
  (`isPositional`), as they do for the parser.
- **The editor of the bar is a ref of `Layout.tsx`**, which the bar and the menu both get. An
  item calls `edit`; the editor writes and takes the focus. `toQueryChange` says whether what is
  at the cursor then is to be picked (`suggest`): after a field and after `NOT IN` the editor
  asks for the suggestions. An example is written in the bar and searched by the bar
  (`searchFor`), so it is checked and searched as a typed query is.
- **An item never leaves a text that the parser reads in another way**: an item takes the place
  of a field that still waits for its value (so a field of the second level, a way or a value
  of the tree replaces the field that the thing wrote), `NOT IN` without a term before it keeps
  the cursor before it (`endsWithTerm` of `typing.ts`), and a selection of more than one term
  that becomes a value gets quotes or brackets.
- **Open or closed is state of `Layout.tsx`.** The bar is given its functions once, when the
  editor is made, so the ones about the menu don't change (`useCallback`), and Escape asks
  whether the menu is open by its element.
- **Keys.** The items of both levels are a toolbar with one stop for Tab: the item that had the
  focus last. `QueryBuilder.tsx` moves the focus for ← and →, and for ↑ and ↓ `lines.ts` finds
  the item from where the items are on the page, because the rows wrap. The toolbar of
  `react-aria-components` is not used: on Tab it moves the focus to its last item first, which
  the line under the items would follow.
- **How it looks** is that of the search page: a grey panel with its headings in the sans, as
  the filters have them, the items as buttons in the sans too (decision 244), the icon of a
  thing as its tab and its pills have it, and the parchment of a selected tab for what is open.
  The rows are one line high (DECISIONS.md, decisions 174 and 241).
- **The search guide** is the content page `searching` (`toContentHref`).

## The reading of the query

One line under the bar says in a sentence what the query in the bar asks for (task 10;
glob-portal-infomodel#122, section 2.3): `(place:Batavia event:Payment)~5 year:1680-1690` is
"Documents with “Batavia” (as a place) within 5 words of a payment, from 1680–1690".

```text
packages/search/src/
  indices/documents/readQuery.ts
                            query tree → sentence, with the field registry
  QueryReading.tsx          the line: keeps the text of the bar, parses it a moment after the last
                            key, and reads it when it has no error
  SearchField.tsx           tells the page the text of the bar, with every key
  Layout.tsx                hands that text to the line, through a ref
packages/searchfield/src/
  SearchField.ts            reports its text with every update (`source` in `UpdateState`)
```

- **The sentence is a function of the query tree and the registry.** `readQuery` reads a field
  by how the documents index searches it (`search.documents.by`: words inside an annotation, a
  concept, an event, a text of the document, a year) and names it by its label. So a field that
  is added to the registry is read without a change. The event types and categories give an
  event its label (`findEventType`, `findEventCategory` in `fields/annotationTypes.ts`).
- **A field around brackets is first given to the parts of its value, where the search does
  that** (`spreadFields`): `event:(Payment OR Purchase)` reads as either event. As the compiler
  does it: each value as it is combined (concepts, events, fields of the documents), any of the
  values (names and ids, and events and concepts inside `( … )~N` or next to `NOT IN`), or not
  at all (the words in a tagged person stay together). Then every node has one reading, and the
  lists decide about brackets and commas (`toList`).
- **A sentence says what is searched, or there is none.** `isNotRead` knows what the search
  finds nothing for, or searches in another way than it is written, without a message: quotes
  or brackets without a word, a pill as the value of a title, the earlier `containing(field, …)`
  with a field that is no text. When the compiler changes how it searches, this file follows.
- **It reads the documents.** A tab with records searches a query in another way, so the line
  is on the Documents tab only (DECISIONS.md, decision 189).
- **The line follows the bar, not the search.** The editor reports its text with every update,
  and `Layout.tsx` hands it to the line through a ref (`QueryReadingRef`), as it hands edits to
  the editor of the bar. So the text is state of the line, and only the line is drawn again
  while the user types. The line starts with the query of the page, and reads the text 200 ms
  after the last key (`useDebounced`).
- **A query with an error has no line** (`getQueryErrors`): it is not searched, and the tree
  leaves out what the parser could not read.
- **Room.** On a wide screen the row under the bar is at least one line high (`.under-bar` in
  `Layout.module.css`), so the page does not move when the line comes and goes. The chips of
  the selected filters are under the tabs since task 17, so they no longer move the tabs.
- **The bar is described by the line** and by its problems (`aria-describedby`). The line is no
  live region: it changes with the typing.

## The documents query

How the documents index searches a query tree (task 3).

```text
packages/search/src/
  fields/
    fieldRegistry.ts        per field: name, aliases, label, kind, tabs, and `search.documents`:
                            how the documents index searches it
    annotationTypes.ts      the annotation types of the text; the event types with their category
  indices/
    resolveQuery.server.ts  looks up what the pills refer to: concept ids by label, their narrower
                            concepts, the spellings of records
    pills.ts, resolvedQuery.ts
                            what the two share: the value of a pill, the key of a lookup
  indices/documents/
    compileQuery.server.ts  query tree + what was looked up + selected variants → Elasticsearch query
    queryMessages.ts        what the registry knows without the server: errors and notices
    documentsQuery.live.spec.ts
                            checks on the live index (see Tests)
  elasticsearch/
    yearRange.ts            documents whose dates overlap years: `year:` and the date filter
    searchMessages.ts       how long Elasticsearch searches, and the messages for a search that
                            it stopped or that got no answer
```

- **Which index.** `documentsIndex` (`fields/tabs.ts`) names the index of the documents:
  `annotated-documents.2026.12.09`, the index of 9 December 2026. The alias `documents` stays on
  the index before it until the portal is ready for the new one, and the two can't both be
  served: their annotations and date fields differ. It is the one name to change for a next
  version, or back to the alias (DECISIONS.md, decision 354).
- **The text and its annotations are one field.** `annotatedText` holds the words, and the
  annotations as tokens at each word that is tagged: `ner:Place` for a thing, `event:Payment`
  for an event, `placeId:GLOB2_894`, `personId:<concept id>`. A name of two words is two tagged
  words. `toAnnotationToken` (`fields/annotationTypes.ts`) writes the token of a type, and is
  the one place that knows how. So "inside an annotation" (`person:adriaan`), "near"
  (`( … )~N`) and `NOT IN` are `intervals` queries on that field, with `overlapping` and
  `not_overlapping` filters.
- **The registry says how a field is searched** (`DocumentsSearch`): `annotation` (words inside
  an annotation of a type; a picked record by its id token, or by the spellings of its record),
  `names` (polities: place mentions with the names of the record), `concept` (the id paths of the
  document, and the concept ids in the text), `event`, `text`, `keyword`, `years`, `translation`.
  A field of the index that appears or changes is a change in the registry.
- **Two steps.** The text holds ids and words, not the labels and names a user writes. So
  `resolveQuery` first looks up the concepts and names of the pills in the reference indexes
  (`thesaurus-objects`, `person-objects`, `ship-objects`, `organization-objects`, `polity-objects`,
  and the ways to concepts of `documents` and `person-objects` for narrower concepts), and keeps
  the answers while the server runs. `compileQuery` then needs no requests, which makes it testable with
  snapshots.
- **The Elasticsearch client is handed in.** `indices/documents/index.ts` is also loaded in the
  browser (the server functions validate with the list of indexes), so nothing it imports may
  import the client. The server function passes it: `index.compile(query, { elastic, expansions })`.
- **A word is searched as a phrase.** The index splits a word at a hyphen or another sign
  (`gouverneur-generaal`), and its parts are to be found next to each other, not either of
  them. A regular expression is put in small letters, as the words of the index are.
- **Spelling variants** are part of the compiled query for plain words: a word becomes the word
  or any of its selected variants, each variant as a phrase. A phrase in quotes is searched as
  written, also a single word in quotes (DECISIONS.md, decision 172).
- **Translations.** The English translation of a document is one text field (`translation`),
  which the registry names. What is inside `translation:( … )` is compiled for that field, as
  the words of the text are but without spelling variants; the field has the standard analyzer,
  so a word is found as it is written. `translation:*` is a document with words in its
  translation: some have an empty one. It is a wildcard inside two negations (`unmarked`), so
  that the index marks no word of the translation for it (DECISIONS.md, decision 374).
  `findTranslationField` gives the field to the code that asks for snippets.
- **The occupations below an occupation** are read from the ways of the persons
  (`personOccupation.tree`) as well as those of the documents: the index of 9 December has no
  ways to the occupations of a document (`professionIdPaths` is empty; DECISIONS.md, decision 359).
- **An answer of a part of the index is a failure.** When a part of the index fails,
  Elasticsearch answers with the results of the other parts. `failIfNotWhole`
  (`elasticsearch/searchMessages.ts`) fails the result list and the snippets for such an
  answer, so that it is not shown as all of the results.

## The tabs

One query, a tab per object type with its count (task 6).

```text
packages/router/src/params/
  searchTabs.ts             the tabs and their order; `documents` is the tab of a url without one
  searchUrlParams.ts        `tab`, and the facets of a tab as `<tab>.<key>`
packages/search/src/
  fields/
    tabs.ts                 per tab: label, icon, Elasticsearch index, its date fields and the
                            fields of the second line of a result
    fieldRegistry.ts        per field `search.<tab>`: how a tab searches it, when it can
  indices/
    index.ts                the index of every tab
    whyNotSearched.ts       why a tab can't search a query: the reason for its dash
    records/
      index.ts              makes the index of a tab with records
      compileRecordsQuery.ts
                            query tree + what was looked up + selected variants → Elasticsearch query
      toResult.ts, preferredLabel.ts
                            a record as a result
  elasticsearch/
    countTabs.ts            the counts of all tabs in one `_msearch`, or in as many as the
                            search server takes (requestSize.server.ts)
    tabCounts.server.ts     its server function
  ResultTabs.tsx            the tabs
  utils/
    useActiveIndex.ts       the open tab, from the url
    tabFacets.ts            the facets of a tab among the selected values of all tabs
    shownTabs.ts            which tabs are shown, and the text of a count
```

- **The object indexes are built alike** (`reference-data-pipeline/data/paths`): `id`, `label`,
  `title` with every name, dates, places and the fields of the type. So the tabs with records are
  one index definition (`indices/records/index.ts`) with the tab as its argument. What differs per
  tab is data: the tab definitions and the registry.
- **A field with a hierarchy holds ways** (`hierarchy/paths.ts`; since the indexes of 6 December
  2026): each value is the way to a concept or place from broad to narrow, `a|b|c`, of the ids of
  the records in their index (`thesaurus:…`, `place:…`). The field itself is text, in which an id
  is found at any level of a way (`namesRecordQuery`); next to it the index has every start of a
  way as a whole value (`place.tree`), which is what is counted and filtered. The index has no
  field with the whole ways as values.
- **The registry says how a tab searches a field** (`RecordsSearch`): `record` (the names of the
  records of the tab; a picked record by its id), `name`, `names` (the records with a name of
  records in another index, in their own names or as a whole value of a field), `link` (the
  records that name a record of another index: the ships with a place, or with an owner),
  `concept` (the records with the concept or a narrower one), `conceptRecord` (the concepts
  themselves), `years` and `value` (the value as a whole value of a field: the country of a
  place; with `labelled`, the id of a scheme or a collection of the thesaurus, which a typed
  value is looked up for by the words of its label). A `record` search with `within` is also
  the records within the picked one: a place on the Places tab, as `place:` is on every other
  tab. A field without a search for a tab can't be searched there; that can be the documents
  (`country:`, `scheme:`, `collection:` are about records alone, task 19).
- **A concept or a place is found by the ways to it.** The ways of a record have every level
  above its own value. So a search for a concept finds the records with it or with a concept
  below it, and `place:` finds the records of a place and of the places within it, without a
  lookup of what is below (`compileRecordsQuery.ts`: `paths` of a `concept` or `link` search).
- **A field of ids does not always name a record by the address of the record itself**: an owner
  is `…/actor:Person_1` for `person:Person_1`, a ruler a placeholder label, a place of a person a
  GeoNames address. So `resolveQuery` looks up the identifiers of the record that a `link` asks
  for, and the compiler matches the identifier at the end of a whole value (`fields`), or the id
  or an address elsewhere at a level of a way (`paths`).
- **A tab searches a query only when every part of it applies** (`whyNotSearched`). That function
  runs in the browser for the dash and its reason, and on the server so that the tab is not
  counted or searched. It answers for every tab: a tab with records can't search what is about
  the text of documents or a field of other records, the documents can't search a field that
  has no `search.documents` in the registry. `readQuery` has no sentence for such a query.
- **A place that is no record of ours** (a GeoNames address that the gazetteer does not have,
  from the filter of places) is a pill with that address as its id (`isOwnRecord`,
  `indices/pills.ts`). `resolveQuery` names it by that address without asking the index, so
  the ways of the records find it; the documents search its label inside a tagged place.
- **The lookups are per tab** (`resolveQuery(elastic, query, tab)`): a tab with records needs the
  concepts with a label and the records with a name. Only the text of the documents needs the
  concepts below a concept; those are read from the path fields that the registry names.
- **The counts** are one server function for all tabs. It gets the selected facets of every tab
  and counts each tab with its own (`toTabFacets`). The tabs whose index has records are looked up
  once an hour; the others are not shown.
- **On a phone a tab is its icon and its count** (below 48rem, DECISIONS.md decision 236): the
  name is in the tab for a screen reader, one pixel wide, and the brackets of the count are not
  shown. Four in a row; two in a column narrower than 21rem.
- **The open tab is url state only**: `useActiveIndex` reads it, `ResultTabs` writes it with a new
  history entry. The search state of `faceted-search-react` holds the query and the facets of
  every tab; `getSearchState(state, expansions, tab)` picks those of a tab.

## The facets

Each tab has its own facets next to the results (task 7; glob-portal-infomodel#148 and
`docs/search-results-per-tab.md`).

```text
packages/router/src/params/
  facetDefinitions.ts       the facet keys of the documents, for the url (`date`, `ead`, `document_type`)
  searchUrlParams.ts        lets every `<tab>.<name>` through; the search knows which are facets
packages/search/src/
  fields/facets.ts          per tab its facets, in order: key, label, type, field of the index,
                            and the field of the query language for "add to search"
  elasticsearch/
    facetFilters.ts         selected values → Elasticsearch filters
    facetItems.ts           a value as the sidebar lists it; which values a list shows; searching
                            a tree
    hierarchyFacetItems.server.ts
                            the tree of a hierarchy facet of the documents, with counts and labels;
                            the document types, which are concepts, by the label of their record
    recordTreeFacetItems.server.ts
                            the tree of a facet of records in their hierarchy, from the ways of
                            the index: counts, labels, the rows of a level itself
    resultPoints.server.ts  where the results are, for the globe
    termsFacetItems.server.ts
                            the values of a list facet, with counts and labels
    rangeFacetItems.server.ts, periods.ts
                            the number of results per 25 years
    facetValueLabels.server.ts
                            the labels of selected values, for the chips
    describeValues.ts       how a value of a list is shown: its label, and its pill; and how a
                            concept is shown that a way of the documents leads to (`describeConcepts`)
    findLabels.ts           the records that values refer to, by id or identifier
    findParents.ts          what records are part of: the level above them in the ways to them
    thesaurusRecord.ts      the labels of a record of the thesaurus: a concept scheme, a collection
    labels.server.ts        the labels of the archive (a file of the object store); also those of
                            a document type that has no record in the thesaurus
  hierarchy/                the ways of the indexes (paths.ts), the queries for a level and for
                            a level itself (pathQueries.ts), the tree of a facet (recordTree.ts)
  places/                   the names of places outside the gazetteer; `build/cli.ts` makes the file.
                            geonamesRecords.server.ts: which places at GeoNames have a record
  data/                     geonamesPlaces.json: made by that script
  queries/                  tree-, list- and rangeFacetItemsQueryOptions, facetValueLabelsQueryOptions,
                            resultPointsQueryOptions
  utils/tabFacets.ts        the selected values of a tab among those of all tabs
  utils/wildcards.ts        a wildcard pattern of the query language as a regular expression
```

- **Four types** (`FacetDefinition`): `range` (a period of years over two date fields),
  `hierarchy` (a field of the documents with paths, `a|b|c`: a tree that the browser has whole),
  `recordTree` (records in their hierarchy, concepts or places, from the ways of an object
  index: a tree of which the first level is a list) and `terms` (a field of ids or names: a
  list). An index has one list of them, `facets`. A new facet is a line in `tabFacets`.
- **The hierarchy is in the indexes** (since 6 December 2026; before that it was read from the
  thesaurus into a file). `recordTreeFacetItems.server.ts` asks for every value of the `.tree`
  field of a facet: the starts of the ways, so every level with the number of results at or
  below it, in one request. `hierarchy/recordTree.ts` puts each level under the one above it.
  A record with two ways to it (a concept with two broader concepts, a place in an island and
  in a government) is in the tree twice, with the same number. A ticked level filters on its
  way (`atOrBelowQuery`), which everything at or below it has.
- **A level that is a value itself** (a person can be a *steward*, and a *steward's mate* below
  it) has a first row for itself, `a|b|` (`toOwnId`, `toTreeLevel` in `hierarchy/paths.ts`): the
  filter of that row is the level without what is below it. The row reads "not further
  specified" (`ownLabel`), quieter than a name (`FacetItem.itself`); its chip, which is not
  under its level, has the name too (`toOwnLabel`). A level is ticked when every row
  below it is; with this row that says what is filtered. The index has no field with the whole
  ways, and the starts of the ways of a level and of what is below it are the same. But the
  starts of one way follow each other in the index, so the level itself is its way with no
  longer start right after it: an `intervals` query (`itselfQuery`, `hierarchy/pathQueries.ts`).
  The tree counts it for every level with levels below it, in a second request
  (`countItself`). The tree of the Concepts tab has no such rows: its values are the results,
  and it shows only the levels with levels below them (`ofResults`).
- **The first level of such a tree is a list**, as a `terms` facet is: the persons name 8,458
  places at the first level. The server searches the whole tree for the text of the search
  field (`listTree`), and gives the items with a selected value in them and then the hundred
  with the most results, each with all that is below it. The browser shows ten of them and
  more on request (`ListFacet.tsx`).
- **The ticks are the selection of the tree.** `FacetTree` gives the tree of
  `react-aria-components` the ticked rows as its selection (`selectedKeys`) and reads a press
  from what it hands back (`onSelectionChange`): the one row that differs. So a click on a
  checkbox, a click on a row and Space on a row are one thing, and a row says to a screen
  reader whether it is ticked. The checkbox of a row is the `selection` slot of the tree; a
  level with only some rows ticked gets its dash from the ticks.
- **The ticks of a tree** (`utils/treeSelection.ts`, used by `FacetTree`) are kept as the menu of
  entity tags in the viewer keeps its own: by the rows at the ends of the tree, with the levels
  above them derived (ticked, or partly ticked with a dash). `toKey` says which rows are the same
  thing in another place, for a tree of concepts the concept of a row (`toRowKey`): a concept
  with two broader concepts is ticked in both places. The url holds as few rows as say the same;
  a row stands for all below it. A selected value that the tree does not have stays selected,
  and a concept without the way to it in the url is ticked where it is. This replaces
  `Hierarchy` of `@knaw-huc/faceted-search-react`, which keeps ticks by the place of a row.
- **Places outside the gazetteer** have their name from `data/geonamesPlaces.json`
  (`places/build/cli.ts`, from the files of GeoNames). The persons name 8,275 places by their
  address at GeoNames, and 85 of those have a record. The others are not looked up:
  `getPlacesWithoutRecord` (`places/geonamesRecords.server.ts`) reads which addresses at GeoNames
  the records have as an identifier, in one request without values, kept for an hour. When that
  can't be read, every value is looked up as before.
- **The documents have two list filters of their own** (task 25). *Language*: the index has the
  code of a language (`nld`); `fields/languages.ts` names it in English for the list and reads
  `language:French` back to its code, and a wildcard to the codes of the languages whose name or
  code fits it (`findLanguageCodes`, the `toValues` of the field in the registry). *Settlement*:
  the index joins the settlements of a document that was sent from more than one
  (`Batavia,Surat`); `elasticsearch/joinedValues.ts` counts each part with every joined value it
  is in (`countParts`) and finds a part in all of them (`hasPart`), for the filter, for
  `settlement:` and for its suggestions. `hasPart` is one regular expression, `(.*,)?part(,.*)?`,
  in which a wildcard of the query stands for letters of one part (`[^,]*`): `b*n` is not
  `Batavia,Ceylon`. `utils/wildcards.ts` reads a wildcard pattern for both (`rewriteWildcards`).
  A result shows each settlement of its document as a tag of its own (`toDocumentResult`).
- **The settlements are on the globe of the Documents tab**, each as large as its number of
  documents. The index has their names, not their places: `places/settlementPlaces.ts` reads the
  place of each from `data/settlementPlaces.json`, which `settlements:build`
  (`places/build/settlements.ts`) makes from the records of the documents. `WorldMap` of
  `@globalise/map` takes a radius per place for it (`placeRadius` as a function). The pointer and
  a click skip a place on the far side of the globe (`projectPlace` in `drawMap.ts`, taken from
  the draft of upstream PR #192): the projection has a position for those too.
- **The globe** (`ResultsGlobe.tsx`) is the last of the facets of a tab whose definition has
  `globe`, the key of its place facet. `resultPoints.server.ts` counts the places of the results as
  the facet does, and `locateValues` gives each its coordinates: of its record, or of GeoNames.
  Of a tree every level is a place, so a dot is a place with the places within it, and a place
  with two ways to it is one dot. `@globalise/map` draws them. A click sets the facet to that
  place, so the chip and the url are those of the facet. The Places tab has a facet for it that
  is not listed (`hidden`): the places themselves. The globe
  is loaded when a tab with one is opened. One finger or the mouse turns it, the wheel zooms
  it, and so do two fingers (`handleDrag.ts` of `@globalise/map`, DECISIONS.md decision 235):
  the drag takes the touches before the zoom behaviour sees them, so it zooms itself and tells
  the zoom behaviour the scale when it ends. Only the fingers on the globe itself count.
- **Cards of values.** The pointer on a value of a facet that is a record shows its card
  (`RecordPreview.tsx`): the popover card and the preview card of the design package, as the tags
  of the viewer use them, filled by `getResourcePreview` of `@globalise/object-card` from the
  record at its address (`entityResourceQueryOptions`, read when the card first opens). The
  card is a portal inside the label of a checkbox, so it keeps its clicks to itself.
  `FacetTree` gets the address of a value from its facet (`toRecordUri`): the record at the end
  of the way of a level, a document type, a value of a list that is an address of ours. The globe gives the
  same preview to `renderPopoverPlace` of the map. `WorldMap` shows it in the attached popover
  card of the design package (`AttachedPopoverCard` with `usePopoverCardState` and
  `useAttachedHover`, which the viewer uses for its tags; exported from `@globalise/design`
  for this): anchored where the pointer came onto the place, and open while the pointer is on
  the place or on the card, so its link to the full card can be clicked. This is the direction
  of upstream PR #192. So `@globalise/search` depends on `@globalise/object-card`.
- **Scrolling.** The page scrolls with its results. The panel of the filters sticks under the
  search bar and is as high as the rest of the view at most; its list of facets scrolls in it
  (see "The frame of the page"). The values of a facet scroll in a frame of their own: the
  tree of `FacetTree` is at most `min(17rem, 45dvh)` high, and its `Virtualizer` draws the rows
  in view. So a list holds every value that the server sends, 1,000 at most
  (`maxListedValues`); there is no "Show more".
- **Keys.** A facet has a key within its tab (`occupation`); in the url and in the search state of
  the library it is `toStateKey`: the key itself for the documents, `persons.occupation` for the
  other tabs. A range has its key on every tab alike (`date`), so the period is shared. The
  server functions get the facets of one tab, by their own keys (`toTabFacets`).
- **Filters.** `toFacetFilters`: one filter per facet with a selection, so the values of a
  facet are alternatives and the facets narrow each other down; a period keeps what overlaps it
  (`overlapsYears`, for the records also by one date). No filter needs a lookup.
- **Counts.** Each facet asks for its own values, with the query and the selected values of the
  other facets (`withoutFacet`), so ticking a value does not ask for its own list again.
- **Labels.** The values of the records are ids. `describeValues` gives each value of a list its
  label: a name as it is, a record by `findRecords` (one request for all values of a list, or
  as many as the search server takes them in: see "What the search server takes"; kept for ten
  minutes), a concept scheme by its record in the thesaurus (kept for a day). A level of
  a tree is described the same way (`describeRecords`), by the id at the end of its way, which
  is the id of its record in its index. A value without a label is not listed; a level without
  one is shown by its id when something below it has a label.
- **Trees.** `hierarchyFacetItems` keeps the tree of a filter without a search for an hour. The
  levels of the Document type tree are concepts, labelled by their record in the thesaurus; a
  tree in which a concept did not get that label is given but not kept, so that a thesaurus
  that is away for a moment does not leave its mark for an hour (DECISIONS.md, decision 375).
  `toHierarchyFacetTree` builds the tree from the buckets and finds a level by its path in a
  map, not among its siblings: a level of the archive tree has 1,500 (upstream #403, decision
  384; `toHierarchyFacetTree.bench.ts`).
- **Lists.** `termsFacetItems` counts every value of the field (the largest has 8,768), keeps
  those whose label or another name of their record has the text of the search field, and gives
  the selected ones and the hundred with the most results (`listValues`). The browser shows ten of them and more on
  request.
- **The search field** above the facets is state of `Layout.tsx`, per tab, debounced. The lists
  and the trees of records ask the server with it; the trees of the documents, which the browser
  has whole, are searched there (`filterTree`). A searched tree starts open down to what was
  found (`findPathIds`).
- **Selection.** The library keeps the selected values (`useFilterFacetSelection`) and works out a
  tree selection (`Hierarchy`) from every value it is given, so a list always includes the
  selected values, and a searched tree is given whole and shown in part.
- **Add to search.** A value of a list or of a tree of records comes with its pill as query text
  (`FacetItem.pill`), made on the server from the facet definition and the record of the value.
  A tree of the documents makes the pills of its values in the browser, from their path and
  label: it has thousands of values.
  `useAddToSearch` writes it
  to `q` and empties the selection of the facet, in one navigation. The field
  registry has a search on the tab of the facet for every field that a facet writes
  (`fields/facets.spec.ts` checks that).
- **Chips.** `Selection.tsx` builds the chips from the search state and the facet definitions, and
  asks `facetValueLabels` for the labels: the facets are not always on the page. It is on the
  page twice on a phone: under the bar, on one line, and in a bar at the end of the panel of the
  filters (`wraps`), on as many lines as the chips need, in a room of its own that scrolls when
  they are many. At the end, so that a chip that comes or goes does not move the values.
- **On a phone the filters are a panel over the page** (`FilterPanel.tsx`: a modal of
  `react-aria-components`, below 48rem), which comes in from the left. Its button is in a row
  with a button that looks as the search field of the filters; the row sticks under the search
  bar, and the open panel has the same row at its top, with the real field. The library draws
  the panel outside the element of the search, so it has the class `theme` of
  `Search.module.css` itself: the colours and the buttons of the search.
- **The date by touch** (`RangeFacet.module.css`, `Histogram.tsx`). For a coarse pointer the
  thumbs of the slider are larger and can be taken from the room around them (44 px), and the
  track takes a tap in the room around its line. The tooltip of a bar is opened by the histogram
  itself (`isOpen` of the trigger): the pointer and the keyboard open it through the trigger, as
  before, and a press on a bar opens it too, which is what a finger has.

## The result list

Every tab shows the same row (glob-portal-infomodel#159, `docs/search-results-per-tab.md`; laid
out as in #158): the badge of the type with the dates under it, the title and one more line. A
result is `DocumentIndexModel`: `id`, `type`, `title`, `period` (no, one or two dates) and
`subline`; a document adds its place in the archive and its snippets. The line with that place
(`ArchivePath`) holds every level, the ones that are not seen too, hidden from the eye in
`Result.module.css`: the name of the button comes from what is in it, not from a label.

```text
packages/router/src/params/
  searchUrlParams.ts        `page`, `size` (`searchPageSizes`: 10, 25, 50) and `sort`
packages/search/src/
  fields/tabs.ts            per tab: `dates` (its first and last date field), `details` (the fields
                            of the second line), `partOf` (the ways that say what a result is
                            part of) and `archiveOrder`
  indices/
    dateText.ts             the date of a document ("11 Feb 1694") and the years of a record
    sorts.ts                the orders, which a tab has, and how Elasticsearch sorts them
    documents/toResult.ts   scans, settlement, archival path, snippets
    documents/snippets.ts   how many snippets are shown (3), added at a time and counted at most
    documents/DocumentResultContent.tsx
                            the archival path, the snippets with their scans, their number and
                            the buttons for more and fewer
    records/toResult.ts     years, label, the types by their labels
  elasticsearch/
    search.server.ts        one page of results and their number
    findLabels.ts           the labels of the ids that the results of a page name
    documentSnippets.server.ts
                            all snippets of one document for a search, and their scans
    cutSnippets.ts          the snippets of a text: a passage around its hits, the hits in the
                            middle
    locateSnippets.ts       the scan of each snippet: the scan of its first hit in the offset
                            database
    resultWindow.ts         how far Elasticsearch pages into the results: 10,000
  queries/searchQueryOptions.ts
                            a page of a search; keeps the page before while the next loads
  utils/
    useResultPage.ts        the page, its size and the order, from the url, and how to change them
    pages.ts                the last page, the pages to list, "11–20 of 92"
  Results.tsx, ResultsBar.tsx, Result.tsx, Pagination.tsx
```

- **What a tab shows is data**: `tabDefinitions` names the fields. The server asks the index for
  those fields only (`source`), and `toRecordResult` reads them for every tab alike.
- **Labels are looked up once per page.** `getLabelledIds` of the index says which ids a hit
  shows: of a field with ways, the id at the end of each. `search.server.ts` collects them for
  the page and `findLabels` asks the object indexes for their records in one request. A person
  among them gets the first name (`toPreferredLabel`).
- **What a place is part of** is the level above it in the ways to it. A place holds the ways
  to the places that it names (the ones it lies in, but also the ones inside it and next to
  it), not the way to itself. So `findParents.ts` reads the ways to the places of a page from
  the records that name them, in every object index with `place.tree`, in one request.
- **The page, its size and the order are url state.** `useResultPage` reads all three from the
  route and writes them to it, and starts at the first page for another order or size. The
  library's search state has a page and an order too, but it follows the url a render later and
  drops the order when a filter changes; so `toSearchUrlParams` takes the order, the tab and the
  size from the url as it is, and only the query, the facets and the page from the state.
- **A url parameter with the form of a facet of a tab that is none** (`ships.colour`) passes
  through the url untouched and is kept out of the library's state (`url/searchUrlParams.ts`):
  the library breaks on a facet that it does not know.
- **Forced colours** (the high contrast of Windows) take backgrounds away. What is selected or
  ticked by its background alone has a rule for it: the open tab and the chosen order
  (`Search.module.css`), the box of a filter (`FacetTree.module.css`), a pill
  (`SearchField.module.css`) and the bars of the histogram.
- **Fonts.** The search is in the sans (`Search.module.css`), all of it: the title of a
  result, and since decision 241 the heading of a filter and of a group of the + menu too, as
  the sidebar of the viewer.
- **The look is that of the viewer** (decision 241): its greys, its parchment and its paper,
  from the tokens of `@globalise/design`.
  - `Search.module.css` has the ground of the page (`--color-neutral-900`) and four variables
    that the parts read: `--search-link` and `--search-muted` (the colour of a link and of a
    note, for where they are), `--search-selected` (what is selected or open: white, as the
    selected buttons of the viewer, since task 17) and `--results-width` (how wide a result is
    at most). The three colours, with the rules for the buttons, are in its class `theme`, which
    the page has and the panel of the filters on a phone too; the rest is in `search`, for the
    page alone. On a phone, and next to the filters on a small screen, the badge and the dates of
    a result are above its title (below 61rem) and the scan of a snippet above its text (below
    57.5rem): there the list is too narrow for them next to each other.
  - `Layout.module.css` has the frame (see "The frame of the page"): the bar over the full
    width, on the dark ground; `ResultTabs.module.css` has the tabs and the two columns under
    them, and `FilterPanel.module.css` the panel of the filters (`--color-neutral-800`), each
    filter under a bar as the sections of the viewer's sidebar have (`Facet.module.css`).
    `--search-pad` is the room on both sides of the bar and the tabs. `--search-side` is the
    room on both sides of the results: `--search-pad` at least, and more on a screen where
    their column is wider than `--results-width`, so that they are in the middle of it
    (decision 242). The list of results has that room as its padding, so its parchment reaches
    from the filters to the edge of the screen.
- **The frame of the page** (task 17, decisions 275–290). From the top down:
  - `.bar` (`Layout.tsx`): the search bar with the + menu, one line with the reading of the
    query at its start and the query expansion at its end (`.about-query`), and the problems
    of the query. It is `position: sticky` at the top of what the page scrolls in
    (`.site-content` of the app). The page is a flex column, not a grid: a sticky part of a
    grid stays inside its own cell.
  - `ResultsHeader`: the notices about how the documents are searched. The query expansion
    is in the bar since decision 295; its list of variants opens under the end of its own
    line, on the right (decision 318). On a phone the expansion is under the bar, outside what sticks.
  - `ResultTabs`: the tabs, with a place at the end of their row (`ResultsBarSlotContext` in `ResultsBarSlot.ts`)
    into which `ResultsBar` draws itself with a portal: which results are shown, and their
    order. The row wraps, so on a narrower screen those are under the tabs; on a phone
    `ResultsBar` stays above the list. Then, in the panel of the open tab, the filters and the results. The
    filters are inside `TabPanel` because they are of the open tab, and because only what is
    in a panel is drawn once: `Tabs` of `react-aria-components` also draws its children out of
    sight, to collect the tabs, and a `Tree` can't be drawn there.
  - The row of the tabs (`.tabs-row`, marked `data-sticky-row`) sticks under the bar since task
    19 (decision 311), on the ground of the bar, with the room above the tabs inside it.
  - `utils/useStickyHeights.ts` measures the bar, the row of the tabs and the scroller and sets
    `--bar-height`, `--tabs-height` and `--view-height` on the page. On a small screen (below
    48rem wide, or below 34rem high: a phone on its side) it also follows the scrolling: down
    hides the bars (`data-bar-hidden` on the page, which makes `--bar-offset` and
    `--tabs-offset` 0 and lets the bar, the row of the tabs and the row of the filters stick
    above the view), up shows them, as does typing in the bar; the bar stays while the + menu
    is open (`data-stays`). The row of the tabs sticks at `--bar-offset`; what is under it
    (the panel of the filters, their row on a phone) at `--sticky-offset`, the sum of
    `--bar-offset` and `--tabs-offset`.
  - `utils/useTopInView.ts` gives the panel of the filters `--panel-top`: where its place is
    in the view, and no higher than where it sticks. The panel is `--view-height` minus that
    high at most, so it ends at the end of the screen before it sticks too. It hears of a
    change of the bars through an event on the page (`stickyChange`). And `--panel-bottom`:
    how much of the view is under the end of its place. At the end of the results the compact
    footer of the site (upstream #320) comes into view, and the panel gets shorter by that
    much, where it would otherwise be pushed up under the row of the tabs.
  - **Buttons** have the corners and the colours of the viewer's. A group of which one is
    chosen is `toggle-group`/`toggle` of the design package with `Segmented.module.css`, which
    lets the group wrap on a narrow screen and keeps its round corners (the line around it is
    the group's border, the lines between the buttons its ground). The tabs are such a group
    (`data-size="compact"`); a tab that is not open shows `toRoundedCountText`
    (`utils/shownTabs.ts`). On a phone the tabs are on two full rows: a tab is one of
    `toTabColumns` columns wide (a flex basis, set through `--tab-columns`) and the open tab
    two, so that the rows break at the same place wherever the open tab is, and a row with
    room left shares it.
  - **Tooltips** are those of the design package (`Tooltip`, class `tooltip`), as in the
    viewer; nothing has a native `title` but a pill and a problem in the text of the bar (decision 284). `Hint.tsx` is for what is no control (a heading, a
    tab, a word): the `Tooltip` of the library needs something that takes the focus.
  - **The pages** are `PrevNextInputBrowser` of the viewer, from the new entry
    `@globalise/manifest/navigation` (which has no part of the viewer in it). Its look is in
    the viewer's stylesheet, for what is inside `.manifest-viewer`; `Pagination.module.css`
    repeats those rules for the search.
  - **The suggestions and the + menu.** While the menu is open the list of suggestions is
    moved down by the height of the menu (`--suggestions-offset`, set by `Layout.tsx`, read in
    `SearchField.module.css`). "Show more suggestions" is a suggestion that picks `more`
    (`@knaw-huc/searchfield`): the bar asks `suggest` again with `more: 1`, the server answers
    with lists three times as long (`findSuggestions.server.ts`, twice at most), and the bar
    selects the line where the shorter list ended. The menu folds while the value of a field
    is typed: `Layout.tsx` tells it the text of the bar when that changes (`onTypedRef`), and
    it asks `getTyping` of the searchfield whether a value is being typed; what the menu
    writes itself does not fold it.
  - **A filter and "add to search".** The heading of the panel names the tab, the legend
    under its search field says what the box and the + do, the + has a tooltip with the term
    that it adds (`AddToSearchHint.tsx`, which reads the pill back with `decodeEntityToken`),
    and while the
    pointer or the focus is on a + the search bar is marked (`showsWhereItGoes` in
    `utils/useAddToSearch.ts` sets `data-receives` on the bar; in the DOM, so that nothing is
    drawn again).
  - `Results.module.css` and `Result.module.css`: the list is the parchment that the viewer
    has around a scan (`--color-parchment-300`), a result a sheet of paper on it
    (`--color-parchment-50`) with black text. A result sets `--search-link` and
    `--search-muted` to dark shades, so what is inside it (the snippets, "Show all", a
    message with "Try again") can be read on paper without a rule of its own.
  - `SearchField.module.css`: the bar is a white field with the light theme of the editor (a
    dark cursor) and the dark shades of the palette for the parts of a query; its list of
    suggestions stays dark, as the menus of the viewer.
- **The order** is by relevance, by inventory number on the tab with `archiveOrder` (the number
  read from the text with a script, then the text, then the name of the document: so 1171A is
  after 1170 and before 1172; `inventory-desc` is all three the other way round), or by date on
  the tabs with `dates`: a script sort on the
  earliest (oldest first) or latest (newest first) of the dates in both date fields, undated
  last (`indices/sorts.ts`). Both fields, because a record can have only a first or only a last
  date; `year:` reads the records the same way (`overlapsYears` with `orOneDate`).
- **A failed search** is caught by `RequestErrorBoundary`, which starts again when anything in
  the url changes: the query, a filter, the tab, the page, its size or the order.
- **What a screen reader is told** is one status in `Results.tsx` that is always on the page and
  not on the screen (`useSay`): how many results the page has, that there are none, or why the
  tab is not searched. It gets its text when the search is done; a status that comes onto the
  page with its text in it is often not said. On another page of results the focus goes to the
  top of the list.
- **The number of results** comes with the page (`track_total_hits`), and gives the last page:
  no further than the 10,000th result, which is as far as Elasticsearch pages.
- **The snippets of a document** come after the list. The search of the list only says how many
  a result will show (`highlight`, three fragments, counted and not shown: they are the best
  passages of a document, not the first), so that a result keeps their room. When a document
  comes into view, or nearly (`utils/useInView.ts`), `documentSnippets` gives its number of
  snippets, and as many of them as are listed, in the order of the text, each with its scan.
  Those are cut by the search itself, with the hit in the middle, so a document can have one
  snippet more or fewer than the room that the list kept. See
  "Snippets and the viewer" below.
- **Loading.** The list is a query (`useQuery`), not a suspense query, so that the page before
  stays while another page or order of the same search loads. A failed page is thrown to
  `RequestErrorBoundary`, which shows "Try again".
- **The years of a ship** come after the list, as the snippets of a document do. The index has
  few of the dates of a ship, so a tab with `yearsFromRecords` (the ships) asks `activeYears`
  (`elasticsearch/activeYears.server.ts`) for the ships of the page: it reads the record of each
  ship and of each of its voyages from the data of the portal (16 at a time, six seconds for a
  page, kept for a day; a ship that failed is not tried again for ten minutes), and
  `indices/records/activeYears.ts` takes the first and the last year of every period in
  them, but not of their sources. Only a strict name (`ship:…`, `voyage:…`) is made into an
  address. A ship that could not be read whole is not in the answer. Until the answer is
  there, and for a ship that is not in it, the row shows the years of the index; the rows keep
  room for the years, so the list does not move. The order and the Date filter still go by
  the index.
- **What the years are** is said above them where the tab has a `datesLabel`: "active" for the
  persons, the ships and the organisations.

## Requests: the time limit and failures

No request of the search page takes more than ten seconds without a message, and a request that
failed says so with a way to send it again (task 12).

```text
packages/search/src/
  queries/withinTimeLimit.ts
                            asks, asks again after a failure, and stops after ten seconds
  queries/*QueryOptions.ts  each wraps its server function in it, with `retry: false`
  elasticsearch/
    searchMessages.ts       `searchTimeout` (8 s), the messages, and which errors are messages
    client.server.ts        the Elasticsearch client: ten seconds for an answer, one retry
    requestSize.server.ts   what the search server takes in a request, and requests in parts
                            that fit: `toRequestBatches`, `searchTogether`
    sizedConnection.server.ts
                            the connection of the client, which does not send a larger request
  RequestErrorBoundary.tsx, RequestError.tsx
                            a failed request as a message with "Try again", in place
```

- **One limit in the browser, around everything.** The route `/search` is not rendered on the
  server, so every request starts in the browser. `withinTimeLimit(ask)` gives a request ten
  seconds, its retries included. Then it stops the request (the signal that `ask` gets) and
  fails with `noAnswerMessage`. A request that did not reach the server (`fetch` fails with a
  `TypeError`) is sent again, twice, a second apart; an error that the server answered with is
  not: the same request would get it again. TanStack Query does not retry these queries: there
  each retry would start its own time. And it sends them also when the browser says that it is
  offline (`networkMode: 'always'`): it would wait for the network without a word, where a
  request that fails says so. Both are `askedWithinTimeLimit`, which goes in the options of
  every query that asks with `withinTimeLimit`. A query that can be cancelled (the suggestions, the
  years of the ships) hands its own signal in, and is not asked again once that is stopped.
- **What a request can ask for.** Every search request passes `GlobaliseSearchStateSchema`
  (`elastic.server.ts`): a query tree of 200 kB and 200 levels at most, with no part that asks
  the index for every word it has. That is a wildcard of `*` and `?` alone, a regular
  expression of "any character" alone (`/.*/`, `/.+/`), or a word that ends in `*` with nothing
  before it; the search bar refuses the same with the same rules (`isBareWildcard` and
  `isBareRegex` of the searchfield package), but a request can be written by hand
  (DECISIONS.md, decisions 246, 248 and 249). A wildcard or an expression with anything else in
  it passes, however broad: the time limit below is for those. The search server itself is not
  protected by this.
- **Elasticsearch stops earlier.** The searches for the results, the counts of the tabs, the
  values of the facets, the places of the globe and the snippets have `timeout: searchTimeout`,
  eight seconds: the server function then fails with the message that says what to change
  (`toTimeoutMessage`: a wildcard that is too broad, or a search that is too broad), which is
  in the browser before the ten seconds are over. `isSearchMessage` knows such a message from
  other errors, so that the page shows it as it is. The lookups before a search
  (`resolveQuery`), the counts of the suggestions and the hits for the viewer
  have no such limit: they end at the ten seconds of the client and of the page.
- **What the search server takes.** Since December 2026 the server in front of the index
  (nginx) answers a request with a body of more than some 10,000 bytes with an error page of
  its own, within milliseconds, before Elasticsearch sees it (DECISIONS.md, task 22, has the
  measurements). It took 1 MB before; the cause is on the server, and not ours to repair.
  `maxRequestBytes` (`requestSize.server.ts`) is that size, of the body as the client zips it.
  Until the server takes more again, which is when that number changes:
  - **A request that names many values is sent in parts.** `toRequestBatches(items, toRequest)`
    divides the items over requests of 9,000 bytes at most, measured by zipping them: the
    records of the values of a filter (`findRecords`: the 703 concepts of the statuses are four
    requests), the counts of the levels of a tree by themselves (`countItself` of
    `recordTreeFacetItems.server.ts`), and the searches of an `_msearch` (`searchTogether`: the
    counts of the tabs and of the suggestions). The parts are sent at once and their answers
    put together, so the callers get what they got from one request.
  - **A request that is still too large is not sent.** `SizedConnection`, the connection of
    the client, fails with `RequestTooLargeError`, whose message is `searchTooLargeMessage`: a
    message for the user, where the page would otherwise show the HTML of the error page. One
    search is known to be that large: the top group of the occupations on the Documents tab
    (some 600 occupations, each searched in the text; an id is 16 bytes however it is zipped).
    `searchTogether` gives such a search no answer: its tab has "?" as its count, a suggestion
    its number of persons only.
  - **The file is loaded in the browser too**, through the indexes (`indices/index.ts` →
    `resolveQuery.server.ts` → `describeValues.ts` → `findLabels.ts`). So it has nothing of
    Node alone (it zips with `CompressionStream`) and does not load the client; the
    connection, which does, is a file of its own that only `client.server.ts` loads.
- **Where a failure shows.** The result list and each facet are inside a `RequestErrorBoundary`,
  which shows the message of the error when it is one for the user, and else its own ("This
  search could not be run. …"). The tabs, the snippets of a document and the tree of the + menu
  show `RequestError` or a note themselves (`isError`). A chip says "label not loaded"; the
  suggestions and the years of a ship are left out, and the page works without them. The viewer
  shows the document without its hits.
- **Other limits on the server**: the lookups of a Dutch label (2 s), the text of an inventory
  number (5 s), the record of a document for its translations, and the records of a page of
  ships (6 s for all). The spelling variants are asked by the browser (5 s).
- **Not under the limit**: the card of a record (a value of a filter, a pill, a place on the
  globe) reads its record with the query of `@globalise/object-card`, which has no limit; the
  card shows the name and "Loading…" (DECISIONS.md, task 12).

## Snippets and the viewer

A snippet shows why a document matched, and opens the viewer at its hit (task 8).

```text
packages/search/src/
  Mention.tsx               a snippet: its label, its text with the hits marked, its link to the viewer
  indices/documents/
    snippets.ts             what a snippet is, how many are shown, what the index is asked to mark
    snippetLink.ts          where a snippet opens in the viewer, and what it says before its text
  elasticsearch/
    documentSnippets.server.ts
                            the snippets of one document for a search, with their scans
    documentHits.server.ts  the hits of a search in the text of a document, with what places
                            them on its scans: for the snippets and for the viewer
    cutSnippets.ts          the text of a document and the places of its hits → its snippets
    locateSnippets.ts       the snippets of a document from its hits (`toDocumentSnippets`):
                            without the hits in text that the index repeats, cut, and each
                            with its scan
    toTranslationSnippet.ts a snippet of the translation as the index writes it → a text and the
                            places of its hits
    pageTranslations.ts     the translation of each page of a document, from its record, and the
                            scan of each snippet of the translation
    scanNumber.ts           "647" of page 0647
    highlightDocument.server.ts
                            the hits of a search in one document, for the viewer
    findHitsInText.ts       the places of those hits in the text of the document
    calculateHtrOffsets.ts, selectTextRangeMappings.server.ts
                            a place in the text of a document → a scan and a place on it (the
                            offset database)
    scanOffsets.ts          the lines of the offset database, counted through the document where
                            the database counts per scan
    repeatedText.ts         the text that the index has too much, and the places without it
    textOffsets.server.ts   fetches the text of an inventory number for that, and checks the result
packages/router/src/params/manifestUrlParams.ts
                            the url parameters of the viewer: `q` and the facets, `snippet`,
                            `hit-index`, and `view` for the text it opens with
packages/app/src/share/useResolveManifestRoute.ts
                            takes them from the url into the stores of the viewer
```

- **A snippet is a text and the places of its hits** (`Snippet`), with the page of its scan.
  It is made on the server from what the `annotated` highlighter of the index writes
  (`[Batavia](ner%3APlace&_hit_term=…)`), so the browser does not get the hit terms, which can
  be thousands of characters. `Mention` shows it with `MarkedText` of the design package, the
  hits in the colour that the viewer gives the hit it is on (`--search-hit-active`). The annotations of the
  text are not shown (DECISIONS.md, decision 153).
- **The search cuts the snippets itself** (DECISIONS.md, decision 243). The index cuts a
  snippet with the text before the hit first, so most snippets of these texts ended at their
  hit. `documentSnippets` asks the index for all of the text of the document with every hit
  marked (`allHitsOfText`, one request, as `highlightDocument` does for the viewer), and
  `cutSnippets` cuts a passage of about `snippetSize` characters (200) around the hits: a hit
  in the middle, with as much text before it as after it; hits within half a snippet of each
  other in one snippet, in the middle as a group; no text in two snippets (two snippets next to
  each other meet halfway between their hits); what a snippet can't have on one side, it has
  on the other; cut at words; not running on into the copy that the index has of the end of
  a document. A snippet is a part of the text as it is, because the viewer finds the hit of a
  snippet by its text. Until its snippets are there, a result keeps about their room
  (`.pending` in `Mention.module.css`, by the width of the list). The three snippets that the search of the list
  counts, and the snippets of the translation, are still cut by the index (`fragment_size` of
  `snippetSize`).
- **A long document is asked for the passages around its hits**, not for all of its text with
  the hits marked: the index writes a marked text of four to five million characters in 7 to
  15 seconds, and the passages in 0.2. From 400 scans on (`isLongDocument`, by the name of the
  document; 885 documents) `toHitsHighlight` asks for the passages, and `findHitsInPassages`
  finds each in the text of the document, which is asked for without marks: the same hits at
  the same places. A passage is looked for after all of the passage before it, at the first
  place where the text also has the annotations of the passage: a text has lines more than once,
  tagged in one place and not in another. The snippets and the viewer both get their hits from
  `locateDocumentHits`, so both follow (DECISIONS.md, decisions 370 and 376).
- **The link** of a snippet is its document with the url parameters of the search and
  `snippet`, its text (`toSnippetHref`). The viewer (`ManifestPage` in `packages/app`) asks
  `highlightDocument` for every hit of that search in the document, finds the hit of the snippet
  by the text, and opens its scan. The index gives the text with its hits marked without the
  white space that a document starts with; `findHitsInText` counts the hits from the start of
  the text as the index has it, where the offset database counts from.
- **From a hit to a scan.** The offset database has, per document, the lines of its text: where
  each starts and ends in the text, and on which scan it is. `calculateHtrOffsets` gives a hit
  its scan and its place there. The scan of a snippet is found with the same function
  (`locateSnippets`), so a snippet and the viewer agree. For some inventory numbers the database
  counts every scan from 0; `countThroughDocument` places the scans after each other first
  (DECISIONS.md, decision 173).
- **The index repeats text.** Where annotations overlap, the text of a document in the index has
  the shared text twice, so a hit after it is further on in the index than in the document, where
  the offset database counts. `findTextRanges` corrects that: `fitLines` checks whether the
  lines of the database end between the words of the text; if not, it fetches the text of the
  inventory number from the data server (`inventory:<number>.txt`, kept for an hour),
  `findRepeatsWithin` reads the two next to each other and gives the repeats, and `skipRepeats`
  counts a part of the text without them. The correction is only used when it makes the lines
  fit. A data server that does not answer is not asked again for a minute. See DECISIONS.md,
  decisions 146 and 147, for what it can't correct.
- **The index repeats the end of a document.** The last part of many documents is in the index
  twice. `findCopyAtEnd` finds that copy in the text itself, before anything else: the longest
  text at the end (or a few words before it) that is also right before it, and that the offset
  database has no lines for. A hit in a copy is the place of the text that it repeats, so two
  hits can be the same place in the document: `withoutRepeatedHits` (for the snippets) and
  `highlightDocument` (for the viewer) keep the first. The hits are all placed before the
  snippets are cut and counted, so "3 of 58 snippets" counts passages of the document.
- **The index of 9 December 2026 does not repeat text**, in the documents that were compared
  with the index before it: neither where annotations overlap nor at the end of a document. The
  two corrections above then do nothing: they act only when the lines of the offset database
  don't fit the text. They stay until the index is final (DECISIONS.md, decision 361).
- **Translations.** `toSnippetHighlight` asks the index to mark the translation field
  (`findTranslationField`) too, with two characters around a hit that no text has, and no
  further than its first 999,999 characters (`maxMarkedTranslation`): the index reads a
  translation again to mark it, and fails for a longer text. Those snippets come first, and are
  found on the page of the record of the document whose translation has their text
  (`locateTranslationSnippets`). `toSnippetLabel` then names
  the text of every snippet of that document, and a translation snippet links to its scan with
  `view=translation`, which opens the translation view of the viewer
  (`useResolveManifestRoute`). A link to a hit of the text leaves the translation view, which
  the viewer would otherwise remember: it has no highlights.

### The way back from the viewer

The search opens again at the result that was opened: a document in the viewer, or a record of
another tab in its object card (task 21; DECISIONS.md, decisions 334 to 339).

```text
packages/search/src/openedResult/
  openedResult.ts           what is remembered and where: `storeOpenedResult`, `readOpenedResult`,
                            and `getOpenedSearchHref` for the viewer
  arrivalContext.ts         what the page comes back to, for the results
  OpenedResultProvider.tsx  reads it when the page opens (around `Layout`, in Search.tsx)
  useOpenedResult.ts        `useRememberOpened` (a link is followed), `useOpenedResult` (is it
                            this document?) and `useShowOpened` (bring its link into view)
```

- **What is remembered.** Following a snippet of a document or the title of a result writes one
  value in the session storage of the browser, under `opened-search-result`: the address of the
  search (`/search?q=rijst&page=2`), the result (the name of a document, the id of a record),
  and for a snippet its place in the list and how many snippets the document was asked for. The address is written from the url
  parameters of the search route (`toHref`), so it is the same text for the same search, and
  not read from the address of the page: when a snippet is followed with the Enter key, the
  press is handled after the router has moved to the viewer. One value:
  the next result that is opened replaces it. The session storage is of one tab of the
  browser and outlives a reload, and the viewer can read it; the url of the viewer has nothing
  of the search left (`useResolveManifestRoute` replaces it by the path of the scan).
- **Coming back.** `OpenedResultProvider` reads the value once, when the search page is put on
  the screen. A result in the list (`DocumentResult` and `RecordResult` in Results.tsx) takes it
  (`useOpenedResult`) when it is that result and the address of the page is that search. For a
  snippet, `Snippets` then asks for as many snippets as were listed, without waiting until it is
  in view. The snippet at that place (`Mention`), or else the title (`Result`), is scrolled to
  the middle of the page
  (`scrollIntoView`, `block: 'center'`), gets the focus unless something else on the page has
  it, and is the current one of the list (`aria-current`, which its mark is styled on). Then the
  provider drops the value: a list that is drawn again on the same visit (another tab and
  back, a filter on and off) does not move the page. The result keeps what it took, so its
  mark stays.
- **Why not the scroll position.** The page is built again when it is opened, and the snippets
  of a document are asked for when it comes into view, so a remembered position would be of
  another page. The router does not restore or reset the scroll of the search either: its
  `scrollToTopSelectors` name the content pages only (`packages/router/src/router.ts`). The
  snippets above the opened one keep their room while they load, so it stays near the middle;
  one of them can be a line longer or shorter.
- **For the viewer and the object cards.** `getOpenedSearchHref()` gives the address of the
  search that a result was opened from last in this tab of the browser, for a "back to the
  results" link. A link to that address, the back button and a reload all come back the same
  way. Exploring from the result (other scans, an object card, another inventory number)
  writes nothing, so the link keeps leading to the result that was opened in the list. Neither
  the viewer nor the cards have that link yet: it is the dev team's (decisions 337 and 339).
- A browser that refuses the session storage remembers nothing, and the page opens at its top.

## What is used from other packages

| Package | What is used |
| --- | --- |
| `@globalise/router` | The `/search` route (`getRouteApi`), the url parameters (`validateSearchUrlParams`, `SearchUrlParams`), the tabs (`searchTabs`, `SearchTab`), the sizes of a page (`searchPageSizes`), which parameters have the form of a facet of a tab (`isTabFacetKey`), `toViewerHref` with the url parameters of the viewer, `toContentHref` for the search guide, `useSearch` |
| `@knaw-huc/searchfield` (`packages/searchfield`) | The search bar (`@knaw-huc/searchfield/react`) and what the + menu writes in it (`QueryEdit`), the parser (`getQuery`), the printer (`printQuery`), the query tree (`TreeQuery`) and `QueryField` |
| `@knaw-huc/faceted-search-react` | `FacetedSearch` and its hooks: the search state, the facet selections, the page (`usePagination`) |
| `@globalise/design` | Styles, icons, `Checkbox`, `Spinner`, `EntityBadge`, `EntityTag`, `MarkedText`, `useIsMobile`, the classes of the toggle group (the tabs), `ToggleGroup` and `Toggle` (the order, the size of a page, the two ways of the card of a pill), `ToolButton` (the pages), `IconInfo` (the search guide), `EntityPreviewCard` and `WrappingPopoverCard` (the card of a record) and more. `Tooltip`, `AttachedPopoverCard` (the card on the globe, through `@globalise/map`). Since task 17 the buttons have the corners of the design package, as in the viewer |
| `@globalise/manifest` | Only its entry `./navigation`: `PrevNextInputBrowser`, `TooltipIconButton` and `BOTTOM_BAR_BUTTON`, for the pages of the results |
| `@globalise/object-card` | `entityResourceQueryOptions` (reads a record), `getResourcePreview` (what its card shows), `RelationLink` and `RelationValue` (what a record names: with a card of its own, or the name only) |
| `@globalise/map` | `WorldMap`, the globe under the facets of the Places tab |
| `@globalise/common` | `asArray`, `getValue` (a label in the preferred language), `isLanguageValue`, `parseDocumentName`, `getPresentationFamily`, `getSVGElement`, `thesaurusBase` (the address of a concept's record), `createObjectCardPath` (the object card of a record), `idBase`, `handle`, `parseCanvasId` and `parseCanvasName` (the scan of a canvas), and `fetchJson`, `findByPath`, `isClassifiedAs`, `getContent` and `label` to read the record of a document |
| `react-aria-components` | Accessible parts: disclosure, tree, slider, popover, dialog, menu, tabs, search field, group |
| `@tanstack/react-query`, `@tanstack/react-start`, `@tanstack/react-router` | Requests, server functions, and `CatchBoundary` for the error message. They come with the app |
| `@elastic/elasticsearch`, `zod`, `d3` | Elasticsearch client, validation of requests, histogram scales |

## The query log

Every query that is searched is kept, with the tab it was searched on, its number of results
and whether a filter was on, to see what users look for and what finds nothing (task 20).
Nothing that says who searched is kept: no address, browser, cookie, session or the rest of the
url (DECISIONS.md, decisions 320 and 328).

```text
packages/search/src/queryLog/
  useLogSearchQuery.ts      once the first page of results of a new query is there, sends it
  logSearchQuery.server.ts  the server function: checks what is sent, has the log of the process
  queryLogStore.server.ts   the table search_queries, and what is kept of a search
  logStore.server.ts        a log of the process: the limit per minute, the time to the minute,
                            and the worker thread that writes; shared with the MCP log (see
                            "The MCP log")
  logWriter.server.ts       what runs in that worker: the SQLite database of a log, opening,
                            writing, deleting the old entries
```

- **When.** `ResultList` (`Results.tsx`) calls `useLogSearchQuery` with the query of the search
  state, the open tab, whether the search has a filter of that tab, and the total of the
  results, once they are there. Not with `q` of the
  url: after the back or forward button, or a + that adds to the query, the url has the new
  query one render before the search state and its results follow, and the query would be
  logged with the number of results of the one before it. It sends a query only when it is
  another than the one it sent last: another page, order, filter or tab of the same query is
  not a new search. A query with an error, a tab that can't search it, or a search that fails
  is not logged. The last query is kept outside the components (which come and go with the
  tabs), so a reload or the back button to a query before logs it again. So does the same
  query after the search bar was emptied: an empty bar ends the query. The request is not
  waited for, and its failure is not shown.
- **With a filter or without.** The number of results is that of the query with the filters
  that are ticked, and a new query keeps the filters. `filtered` says whether a filter of the
  tab was on when the query was logged (1 or 0), not which one. Without it, `results = 0`
  could not be told apart from "nothing in this archive, or in these years". It is null in
  the entries from before 8 December 2026, when it was not kept; a log from before gets the
  column when it is opened (`addMissingColumns` in `logWriter.server.ts`).
- **Where.** `SEARCH_LOG_DB` is the path of the database; without it, nothing is logged, as in
  development and the tests. The server opens it at the first search, and creates the table
  `search_queries` (`id`, `time` in UTC to the minute, `query`, `tab`, `results`, `filtered`). In
  `docker-compose.yaml` it is `/logs/search-log.db`, on the volume `./logs`, which the user of
  the app (uid 1001 in the container) must be able to write to. When the database can't be
  opened, the server says so and the search goes on without a log; the process tries again at
  the first search after a minute (`createLogWriter`), so a folder that is made
  writable later needs no restart. The same covers a new file that several replicas open at
  the same moment: only one can switch it to WAL mode, and SQLite tells the others at once that
  the database is locked, without the wait of a write. With four processes that start together
  on a new file this happened in 40 of 60 runs; all were writing after their next try.
- **The folder on the server.** Which host user uid 1001 of the container is depends on Docker:
  with a Docker that runs as root it is uid 1001 (`sudo chown 1001:1001 logs`). The server of
  globalise.nl runs Docker rootless, as `svc-docker`: there uid 1001 of the container is the
  start of the range of `svc-docker` in `/etc/subuid` plus 1000 (101000 on 8 December 2026),
  and root of the container is `svc-docker` itself. The folder
  `/data/globalise-research-portal/logs` gives that uid access, also to new files:
  `sudo setfacl -m u:101000:rwx -m d:u:101000:rwx logs`. Check it with
  `docker exec <container> sh -c 'touch /logs/test && rm /logs/test'`.
- **Four replicas at once.** Each process of the app has its own connection to the same file,
  in WAL mode: writers wait for each other, readers never wait. SQLite is synchronous: a process
  that waits for the database, or writes to it, does nothing else meanwhile. So each log of a
  process writes in a worker thread of its own (`openLog` in `logStore.server.ts`), and a
  search or a post of the MCP only hands its entries to that thread and goes on. The writer
  waits at most 5 seconds for another (`busyTimeout`); then it drops the entries with a warning.
  Other replicas hold the lock for less than a millisecond, so in use nothing is dropped; four
  processes that write 500 entries each as fast as they can lose none. A log that something
  keeps locked (a tool that has it open for writing, or a plain `vacuum`) holds up its writer,
  not the portal: the entries wait in the thread, no more than the limit per minute lets
  through. An entry is in the database some milliseconds after it was added; what is still in
  the thread when a container stops is lost. WAL needs the file on a local disk that all
  replicas share; not on NFS, so the replicas must run on one host (DECISIONS.md, decision 347).
- **The worker gets its code as text.** The server is one bundle (`dist/server`), in which a
  separate file for the worker would not be: Vite only bundles workers for the browser. So
  `createLogWriter` in `logWriter.server.ts` is a function that uses nothing from outside
  itself, gets `node:sqlite` with `process.getBuiltinModule`, and is started in the worker from
  its source text (`new Worker(source, { eval: true })`). What it says (could not write, could
  not open) it posts to the process, which writes it to its output. Keep that function closed
  when changing it: a name from outside it is not there in the worker.
- **Limits**, because the server function can be called by anyone: a query is cut to 500
  characters, a process takes at most 120 entries a minute, and the database takes no more
  than 1 GB (`max_page_count`). The limit per minute is that of a process, not of a user:
  someone who posts to the server function pushes out the searches of others in that minute.
  The log does not show what is not in it, so the process says in its output how many
  entries of a minute it dropped ("The query log takes 120 entries a minute. Dropped in the
  minute from …"), at its first entry after that minute. Entries older than twelve months are
  deleted, by each process
  once a day. That is done before an entry is written and apart from it, so that a database
  that is full still loses its old entries, and takes new ones again; a delete that fails is
  tried again after a minute.
- **Reading it.** The file can be read while the app writes to it. Recent entries may still be
  in `search-log.db-wal` rather than in `search-log.db`, so copy the database to one file first:

  ```sh
  docker exec <container> node -e "new (require('node:sqlite').DatabaseSync)('/logs/search-log.db').exec(\"vacuum into '/logs/search-log-export.db'\")"
  ```

  and download `./logs/search-log-export.db` (delete it afterwards: `vacuum into` does not
  overwrite a file). For example
  `select query, count(*) from search_queries group by query order by 2 desc`, or
  `… where results = 0 and filtered = 0` for what finds nothing, also without a filter.
- **Not in the image.** `logs` is in `.gitignore` and in `.dockerignore`: the Dockerfile copies
  the whole folder (`COPY . .`), and a build on a machine that has a log would take it along.

## The MCP log

The Globalise MCP server (`mcp.globalise.nl`, repo globalise-huygens/globalise-mcp) lets
assistants such as Claude search the archives. Its tool calls are kept here, to see what it is
used for and what finds nothing (DECISIONS.md, decision 329). It runs on another host than the
portal, so it can't write to the folder of the query log; it posts its calls to the portal
instead. It searches Elasticsearch itself: no search goes through the portal.

```text
packages/search/src/queryLog/
  mcpLog.server.ts          POST /api/mcp-log: checks a batch, writes its calls to the table
                            mcp_tool_calls (logStore.server.ts)
packages/app/src/server.ts  sends /api/mcp-log to it, before the router
```

- **What.** Per call: `time` (UTC, to the minute, as the MCP made the call), `tool`,
  `arguments` (the JSON the assistant sent, cut to 1,000 characters), `results` (the number of
  documents, persons or records for the tools that count; null for the others; 10000 from
  `search_documents` means 10,000 or more), `error` (0 or 1), `ms`, and `version` of the MCP.
  Not kept: the address, client, session or user agent of whoever used the assistant. The
  portal never sees them: the requests come from the MCP server. The prompt of the user does not
  reach the MCP at all; the assistant writes the arguments.
- **Batches.** The MCP collects the calls in memory and posts them once a minute, in one request
  (none when there were none), and on `SIGTERM`. A batch that the portal does not take (no
  answer, 5xx or 429) is posted again the next minute; at most 1,000 calls wait, more are
  dropped and counted, and the portal warns with that number. The portal answers at once:
  it checks the batch and hands it to the worker thread of the log (see "The query log", "Four
  replicas at once"), which writes its calls in one transaction. It does not touch
  Elasticsearch.
- **Where.** `MCP_LOG_DB` is the path of the database; without it, posts are answered but
  nothing is kept, as in development and the tests. Its own file, not that of the query log, so
  that what anyone posts can't fill up the query log. In `docker-compose.yaml`:
  `/logs/mcp-log.db`, in the same folder as the query log, with the same rights.
- **Limits**, as the endpoint is public: a batch is at most 2 MB and 1,000 calls, and a tool
  name is lower case letters, digits and `_`; a batch that does not fit is refused whole (400 or
  413). A process takes 2,000 calls a minute; the database at most 1 GB; entries are deleted
  after twelve months. A time from the MCP more than five minutes ahead or seven days back is
  replaced by the time the batch arrives.
- **Reading it**, as the query log:

  ```sh
  docker exec <container> node -e "new (require('node:sqlite').DatabaseSync)('/logs/mcp-log.db').exec(\"vacuum into '/logs/mcp-log-export.db'\")"
  ```

  For example `select tool, count(*) from mcp_tool_calls group by tool`, calls a day with
  `group by substr(time, 1, 10)`, or `select arguments from mcp_tool_calls where tool =
  'search_documents' and results = 0` for searches that find nothing.

## Tests

- **Unit tests** (Vitest, `*.spec.ts` next to the code): run with `pnpm test` from the root.
  `manual.spec.ts` reads `MANUAL.md`: its example queries are searched without an error, its
  mistakes get the messages it gives, its sentences are those of `readQuery`, and its table of
  fields is the field registry.
- **Checks on the live index** (Vitest, `indices/documents/documentsQuery.live.spec.ts`): compile
  queries and run them on `https://search.globalise.nl`, to check what they find and which words
  they mark. They are skipped in `pnpm test`; run them with
  `LIVE_INDEX=true pnpm vitest run packages/search/src/indices/documents/documentsQuery.live.spec.ts`.
  `suggestions/suggestions.live.spec.ts` does the same for the suggestions. The first also
  checks that every example of the + menu finds documents.
- **End-to-end tests** (Playwright, `packages/e2e/src/*.e2e.ts`): run with
  `pnpm --filter @globalise/e2e exec playwright test` against the live index. The config starts the
  app at `http://localhost:5173` (`E2E_URL`) unless it already runs.
  The home page needs the built content (`pnpm content:build`; `pnpm build` empties `dist`), and
  the snippets need the offset database (`GLOBALISE_DB`): without them, the app doesn't start in
  time, or snippets have no scan.
  - `searchPage`: what the page shows. `searchUrl`: the url parameters. `searchToViewer`: from a
    snippet to the highlighted hit in the viewer (retried: the viewer doesn't always scroll to the
    hit, see DECISIONS.md, decision 10). `queryLanguage`: the syntax of task 2 reaches the index.
  - `searchBar`: the bar of task 4: colours, pills, the faint operators, problems, undo and redo,
    the history and the keyboard. It reads the text of the bar by copying it.
  - `suggestions`: the suggestions of task 5: what is listed for a word, a field name and after a
    field, the hierarchy, picking, and speed and order.
  - `documentsQuery`: what the pills find, the messages, the date filter and the spelling variants.
  - `resultTabs`: the tabs of task 6: the counts in one request, the dash and its reason, the tab
    in the url and the history, the results of each tab and their object cards, a phone-width
    screen.
  - `resultList`: the rows of each tab (date, title, second line, labels instead of ids), the
    pages and their size, and the order.
  - `facets`: the facets of task 7: which each tab has, labels instead of ids, the counts and
    what ticking does, the selection per tab and the shared date, "add to search", the search
    field above the facets, the trees of concepts, the globe, a phone-width screen.
  - `snippets`: the snippets of task 8: what is marked for each kind of query and how, from a
    snippet to the highlighted hit in the viewer for every kind of query, the translation view
    from a link, and the viewer with a search that it can't show.
  - `openedResult`: the way back of task 21: back from the viewer to the snippet that was
    opened, in a list that "Show all" made longer, to a document opened by its title, back
    from an object card to a person, a place and a ship, from a link to the address of the
    search, not in another search, and once per visit.
  - `queryBuilder`: the + menu of task 9: what it lists, the second level of a thing with its
    fields, ways and tree, what an item writes at the cursor and around a selection, the
    suggestions that follow, a query built by clicking, the examples, the search guide, the
    keyboard, a phone-width screen.
  - `queryReading`: the line of task 10: the sentence under the bar, what it follows (the typing,
    the + menu, the back button), no line for an error or on another tab, the page that stays
    where it is, the description of the bar, a phone-width screen.
  - `pillCard`: the card of a pill of task 11: what it shows for a record, a concept, a part of
    the archive and an unknown field, the switch both ways, remove, undo, the keyboard, a
    phone-width screen; and the look of a pill: the letters of the text, as wide as what is in
    it, one line with a long label.
  - `searchLayout`: how the page lines up: the panel of the filters, the tabs on every width,
    the order and the page sizes under the end of the tabs, the bar, the tabs and the results
    in the middle of a large screen, the orders on the narrowest phones (with their borders), the ring of the
    buttons of the bar, the filters on a phone, and the straight corners of the tabs and
    buttons.
  - `workedExamples`: the worked examples of glob-portal-infomodel#122 (section 4), one test
    each, from the query in the bar to what it opens on.
  - `requests`: task 12: a request without an answer is stopped after ten seconds with a message
    and "Try again" (the results, the filters, the tabs, the snippets, the viewer), a request
    that fails once is sent again by the page, and one that keeps failing says so in seconds.
    These tests let the requests hang or fail in the browser; four of them wait the ten seconds.
  - `accessibility`: the Lighthouse accessibility score of `/search?q=batavia` (90 or more, for
    a desktop and for a phone), and the names of the bars of the date histogram. Lighthouse is
    run with `pnpm dlx` at a fixed version: the first run downloads it.
  - `phone`: the way through the search on a phone of 390 px, by touch: the bar, the tabs, the
    filters in their panel, a document in the viewer; and the globe of the filters with two
    fingers (touches sent through the DevTools protocol of Chromium). And the panel of the
    filters by touch, on a screen of 664 px high: "Show more" under its list, a finger that
    scrolls on over an open tree, the chips of the selected filters in the panel, an end of the
    date slider taken next to its thumb, and the tooltip of a bar that is tapped.
  - `searchPage.ts` holds the locators that the tests share.
  - The viewer highlights need the offset database: `data/globalise.db` in the root, or
    `GLOBALISE_DB=<path>`.

## Run

```sh
pnpm start      # then open http://localhost:5173/search
```

Snippets that open in the viewer need the offset database, as for the tests:
`GLOBALISE_DB=<path> pnpm --filter @globalise/app dev`, or put it at `data/globalise.db`.
To try the query log, add `SEARCH_LOG_DB=<path of a new file>` (see "The query log"), and for
the MCP log `MCP_LOG_DB=<path>`.

## Status

Tasks 1 to 12 of [TASKS.md](TASKS.md) are done; each has its section above. What is known and
left is in [DECISIONS.md](DECISIONS.md), under "Known, and left" of each task, and for users in
[MANUAL.md](MANUAL.md), "What the search does not do yet". What waits for the search index: the
dates of the ships, and the ways to the occupations of a document. The object indexes have their
hierarchies since 6 December 2026 (DECISIONS.md, "The new object indexes"). The documents index is
the one of 9 December 2026, with the translations and the document types (DECISIONS.md, "Task 24");
a next version is announced, and `documentsIndex` in `fields/tabs.ts` is the name to change for it.
