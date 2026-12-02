# User manual

How to search with the search page of this package. It is shown at `/search` when the portal runs
with `VITE_SEARCH_VIBE=true`.

Status: task 1 of [TASKS.md](TASKS.md). The page does what the current search does. The query
language below is the current one; task 2 extends it.

## Searching

1. Type a query in the search bar and press Enter, or use the search button. The buttons next to
   the bar undo and redo an edit, and clear the bar.
2. The result list shows the documents that match. Each result has snippets of the text with the
   matching words in bold. More results load when you scroll to the end of the list.
3. Click a snippet to open the document in the viewer, at the scan of the snippet, with the hit
   highlighted.
4. While you type a name of two letters or more, the bar suggests names from the reference data:
   persons, places, ships, concepts and more. Pick one to add it to the query as a token.

When nothing is found, the list says "No documents found." When a search cannot be run, the list
says "This search could not be run. Check the query, or try again." Change the query, or use
"Try again" to send the same search again. A facet that cannot be loaded, and more results that
cannot be loaded at the end of the list, say so in the same way.

## Filters

The facets next to the results narrow the search:

- **Archive**, **Profession** and **Document Type** are trees. Tick a value to keep only the
  documents with that value. Open a value with its arrow to see the values below it. The numbers
  are the documents for the current query and the other filters.
- **Date** is a range of years, set with the slider or the two fields.

The selected filters are shown as chips above the results. Remove one with its ×, or all with
"Clear … filters". On a small screen the facets open with the filter button next to the search bar.

Not working yet, as in the current search: the date range is kept in the url but does not filter
the results, and its histogram shows example numbers. Document Type has few values, because few
documents have a document type in the index.

## Query expansion

When spelling variants or synonyms of your search terms are known, a line above the results says
"There are applied synonyms for the search term(s)". Click it to see the variants per term and
per method: for *paard*, the historical lexicon gives *paerd*, *peerd*, *paart* and more. The
variants come from the kweepeer service (`https://kweepeer.globalise.nl`). They are shown, but
do not change the results yet (task 3).

## The url

A search can be shared or bookmarked: the url holds everything.

| Parameter | Meaning | Example |
| --- | --- | --- |
| `q` | The query | `/search?q=paard` |
| `ead` | Archive, one per selected value | `/search?q=paard&ead=05a67eb9-c02d-58de-9bd7-e39fea577b4c` |
| `profession` | Profession | |
| `document_type` | Document type | |
| `date` | Years, as `from:to` | `/search?q=paard&date=1650:1700` |
| `sort`, `page` | Kept in the url. They do not change the results yet | |

`/search#archive-search` opens the page with the cursor in the search bar.

## Query language

Each query below was run against the live index on 2 December 2026, with the number of documents
it found. How a query is turned into an Elasticsearch query is in
`src/indices/documents/parseQuery.server.ts`, with examples in its test
`parseQuery.server.spec.ts`.

| Query | Finds documents with | Found |
| --- | --- | --- |
| `paard` | the word *paard* | 6,527 |
| `"wilde paarden"` | these words next to each other | 31 |
| `paard zadel` or `paard AND zadel` | both words | 374 |
| `paard OR ezel` | one of the words, or both | 6,705 |
| `paard NOT zadel` | *paard* but not *zadel* | 6,153 |
| `(paard OR ezel) zadel` | *zadel*, and *paard* or *ezel* | 381 |
| `paar*` | words that start with *paar* | 39,695 |
| `paerd~1` | words that differ one letter from *paerd* | 13,565 |
| `"paard zadel"~5` | the phrase, loosely: the words may be up to 5 positions out of place | 56 |
| `near(paard, zadel, 5)` | both words at most 5 words apart, in any order. Takes more than two terms | 68 |
| `/paa?rd(en)?/` | words that match a regular expression | 20,391 |
| `place:batavia` | *batavia* tagged as a place. Also `person:adriaan` | 184,373 |
| `containing(type:person, adriaan)` | the same, written as a function | 32,876 |
| `notcontaining(type:place, batavia)` | *batavia* where it is not tagged as a place | 45,712 |
| `type:place` | any tagged place. Also `type:person`, `type:payment` and other annotation types | 330,770 |
| `placeId:GLOB2_1574` | one specific place, by its id | 1,363 |
| `title:missive` | *missive* in the title of the document | 55,624 |

Good to know:

- Words are matched as whole words, without regard to capitals.
- A place or person picked from the suggestions is searched by its name as plain words, not by
  its id.
- `type:` with a name that is not an annotation type (for example `type:constructor`) cannot be
  run. The list says so, without naming the mistake yet.
- A query with a mistake, such as a bracket that is not closed, is searched as well as possible
  without a warning. Task 2 adds messages for this.
