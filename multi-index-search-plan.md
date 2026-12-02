# Plan: searching multiple indices (starting with Persons)

Goal: one query from the search bar runs against several Elasticsearch indices. Each index has its own results tab with a count. The first new index is Persons (`https://search.globalise.nl/persons`). A query like `person:adriaan` searches Persons *and* still runs the current query on the documents index. More indices (places, ships, organisations, polities, concepts) will follow, so adding one should mean adding a module, not editing shared code.

Background: [glob-portal-infomodel#122 (comment)](https://github.com/globalise-huygens/glob-portal-infomodel/issues/122#issuecomment-6798526715) and the tab design (Manifests · Persons · Organisations · Ships · Place · Documents, each with a count).

## Current state

- **The search package assumes one index.**
  - `'documents'` is hardcoded in `search.server.ts`, `hierarchyFacetItems.server.ts` and `highlightDocument.server.ts`.
  - The facets in `elastic.server.ts` are document fields. The URL params come from one global list in `router/src/params/facetDefinitions.ts`, and the request schema rejects any facet key that isn't a document facet.
  - `parseQuery.server.ts` compiles everything against `annotatedText`.
  - `SearchResult` is in practice always `DocumentSearchResult`.
- **Snippets are in the documents index's own format (since #220).**
  - `search.server.ts` returns the raw output of the annotated-text highlighter as `mentions`, e.g. `[Paard](_hit_term=paard&type%3ADimension)`.
  - `Mention.tsx` parses it with `parseAnnotatedText` and renders it with `MarkedText` from `@globalise/design`. `highlightDocument.server.ts` uses the same parser.
  - `MarkedText` itself is generic (plain text plus ranges to mark), but `parseAnnotatedText` only works for the documents index.
- **The `documents` alias** now points at `annotated-documents.2026.11.05`.
- **The Persons index** (`persons` → `persons.2026.11.04`):
  - `titles` is a **`keyword`** field (no analyzer). `occupations`, `statuses` and `identities` have matching `*IdPaths.tree` fields. The mapping has `start`/`end`, but there is no date data yet.
  - So `person:adriaan` needs a case-insensitive wildcard query: `{ wildcard: { titles: { value: '*adriaan*', case_insensitive: true } } }`. Tested: 5,534 hits in about 30 ms. Phrase, fuzzy and prefix queries on a keyword field match against the whole name, which is weak.
- **Person IDs don't match across the two indices.** In `annotatedText`, persons are `personId:<uuid>`. The Persons index uses `Person_100901`. Persons hits can't yet be linked to the documents that mention them (or the other way around).
- **Rules from the comment:**
  - One query, all tabs. Every tab shows a count.
  - A tab where the query doesn't apply shows "–", not 0.
  - Facets apply only to the active tab and are remembered per tab. The date range is the exception and carries over between tabs.
  - Searches open on Documents by default.
  - Planned Persons facets: date, profession, status, identity, place.

## Design: the query is shared, compiling it is per index

The `TreeQuery` from the search field is the same for every index. Each index has its own compiler, which turns the tree into its own Elasticsearch query, or into `null` when the query doesn't apply (the tab then shows "–").

```ts
// search/src/indices/types.ts
type SearchIndex<Hit, Result extends SearchResult> = {
  key: 'documents' | 'persons';                 // tab + URL value
  label: string;                                // tab label
  icon: EntityTagType;                          // tab icon
  esIndex: string;                              // ES alias
  compile(query: TreeQuery): QueryDslQueryContainer | null;   // null = "–"
  facets: Record<string, HierarchyFacet | RangeFacet>;        // facet key -> ES field for this index
  source: string[];
  highlight?: SearchHighlight;
  toResult(hit: SearchHit<Hit>): Result;
  ResultComponent: ComponentType<{ result: Result }>;
};
```

- The order of entries in the registry is the order of the tabs.
- Indices that don't exist yet aren't in the registry, so they don't get a tab.
- The same facet key can point to different fields per index. For example, `profession` is `professionIdPaths.tree` on documents and `occupationIdPaths.tree` on persons.

## Steps

### Phase 1: Refactor with no change in behaviour

Tests stay green. This can be a separate PR.

1. **Create `search/src/indices/documents/`.**
   - Move the current `parseQuery.server.ts`, `annotationTypeFields.ts`, the `hierarchyFacets`/`rangeFacets` definitions, the hit-to-`DocumentSearchResult` mapping and `DocumentResultContent` into it.
   - Add `indices/index.ts` with the registry, `{ documents }`.
2. **Make `getSearchQuery` work for any index:** `getSearchQuery(index, query, facets, documentId?)`. It calls `index.compile(query)` and builds the facet filters from `index.facets`.
3. **Make the server functions take an index:**
   - `search`, `hierarchyFacetItems` and `rangeFacetItems` take `index: z.enum(indexKeys)` and look up the index in the registry.
   - The facet-key check in the zod schema becomes a `superRefine` against that index's facets.
   - The cache key in `hierarchyFacetItems` becomes `${index}:${key}`.
4. **Leave the document-only features as they are.** `highlightDocument.server.ts`, `getManifestSearchState`, `parseAnnotatedText`, `Mention` and the HTR offsets stay documents-only.
   - `Mention.tsx` and `parseAnnotatedText.ts` (with its spec and bench) move into `indices/documents/` next to `DocumentResultContent.tsx`. `highlightDocument.server.ts` imports the parser from there.
   - Remove the old `DocumentResultContent` from `Result.tsx`, so `Result.tsx` only holds the generic card.
   - `indices/documents/DocumentResultContent.tsx` needs its own CSS module (or imports `../../Result.module.css`), because `Result.module.css` doesn't exist in `indices/documents/`.
5. **Add `index` to the TanStack query keys** (`searchQueryOptions` and the facet query options).

### Phase 2: Tabs and counts

Tabs are the main visible feature, so they come before the Persons module. With only documents in the registry, the bar has one tab.

6. **Add a counts server function**, `searchCounts(query, facets)`.
   - It sends one `msearch` with one `{ size: 0, track_total_hits: true }` request per index and returns `Record<IndexKey, number | null>`.
   - An index whose `compile` returns `null` isn't searched, and its count is `null`.
   - So `person:adriaan` runs the `annotatedText` intervals query on documents and the `titles` query on persons in one round trip.
7. **Add a `tab` URL param** (`IndexKey`, default `documents`) to `SearchUrlParams` in the router.
   - It doesn't fit `SearchState` from faceted-search-react, so read it with `route.useSearch()` and pass the active index down through an `ActiveIndexContext`.
8. **Build a `Tabs` component** between the query expansion banner and the results in `Layout.tsx`.
   - It shows the label, icon and count of every registry entry.
   - A `null` count shows "–" with an explanation on hover.
   - All counts come from the single `searchCounts` call, so they update together.
9. **The results list belongs to the active tab.**
   - `Results` uses `searchQueryOptions(activeIndex, state)`, so only the active tab's results are fetched, with infinite scroll per index.
   - It renders each hit with `activeIndex.ResultComponent`, so `Results` doesn't need a `switch` for every new index.
   - Prefetching a tab's first page on hover is cheap to add later.
10. **The query expansion banner stays above the tabs**, because it describes the shared query.

### Phase 3: The Persons index module

11. **`indices/persons/compile.ts`** walks the `TreeQuery` and keeps only the nodes that apply to persons:
    - **`field` with `person`** (case-insensitive) → a query on `titles`:
      - `term` → wildcard `*v*`, case-insensitive
      - `phrase` → wildcard `*hendrick swaardecroon*`, case-insensitive
      - `prefix-wildcard` → wildcard `*v*`, or `prefix` with `case_insensitive`
      - `regex` → `regexp` with `case_insensitive`
      - `fuzzy` → `fuzzy` on `titles` (weak, see the open questions)
    - **`and` / `or` / `not`:** compile the children and drop the ones that don't apply. If nothing is left, return `null`.
    - **Plain words, other fields, `near`, `containing`/`notcontaining`, `entity`** → don't apply. `entity` with type person can become an `ids` query once the IDs match.
    - **Unit tests** go in `compile.spec.ts`, in the style of `parseQuery.server.spec.ts`.
12. **`PersonSearchResult`**: `{ type: 'person', id, title: titles[0], alternatives: titles.slice(1), occupations, statuses }`.
    - Occupation and status values are UUIDs and need labels. Check whether `facets.json` (`labels.server.ts`) has them, or wait for the SQLite labels.
13. **`indices/persons/PersonResult.tsx`**: a result card built on the generic `Result` component, without the begin/end dates (the index has none yet). `EntityTagType` already includes `'person'`.
    - Persons hits don't have annotated-text snippets, so `parseAnnotatedText` and `Mention` don't apply.
    - Optional: mark the matching part of a name with `MarkedText`. The ranges can be computed in `toResult` from the query value, because the Elasticsearch highlighter on a keyword field marks the whole value.
14. **Register `persons`** in `indices/index.ts`. The Persons tab and its count then appear automatically.

### Phase 4: Facets per tab

15. **Facet definitions live in each index module.** The facet sidebar renders `activeIndex.facets`, and the selection chip row shows only the active tab's selections.
16. **URL params for facets:**
    - To remember selections per tab, prefix the params per tab (e.g. `persons.profession`), except `date`, which is shared.
    - The router can't import the search package, so the facet definitions per index have to live in (or be duplicated into) `@globalise/router`.
    - The simpler alternative is unprefixed params where switching tabs drops everything except `date`. That doesn't follow the design, so I'd go with prefixes.
17. **Persons facets for profession, status and identity** use the existing `*IdPaths.tree` fields and the existing `HierarchyFacet` component. Date and place need index changes first.

## Open questions

**Design (Jona / Lodewijk)**

- **The "Object types" facet vs. the tabs.** The sidebar design has checkboxes for Persons, Organisations, Ships, Documents and Place, and a "Persons" chip in the selection row. That overlaps with the tabs. Does it filter documents by the annotation types they contain (a documents facet on `type:*` tokens), or do the tabs replace it?
- **"Manifests" vs. "Documents".** The design has both tabs. Does "Manifests" mean a separate index (e.g. inventories), or does it map to the current `documents` index?
- **Mixed queries on the Persons tab.** For `person:adriaan peper`, this plan drops the parts that don't apply, so the tab shows persons named adriaan. The alternative is "–" for the whole query. Should plain words without a field (`adriaan`) also search person names?

**Index (Bram)**

- Can `titles` get a text subfield (e.g. `titles.text`) so terms, phrases and fuzzy queries work properly instead of through wildcards?
- Can the `personId` values in `annotatedText` and the Persons `identifier` be made the same, or a mapping provided?
- Labels for occupation and status UUIDs: in `facets.json`, or from the SQLite database?

## Notes

- Phase 1 has no behaviour change, so it can be merged on its own. Phases 2 to 4 are mostly new files and should conflict little with the parser work on `expanded-query-language`.
