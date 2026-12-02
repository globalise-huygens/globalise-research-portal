# User manual

How to search with the search page of the portal, at `/search`.

Status: task 2 of [TASKS.md](TASKS.md). The page does what the search did before, and understands
the query language of glob-portal-infomodel#122 (below). Most fields (`ship:`, `profession:`,
`year:`, …) are understood but not searched yet: that is task 3.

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
it found. How a query is read is tested in `packages/search/src/fields/queryLanguage.spec.ts`; how
it is turned into an Elasticsearch query is in
`packages/search/src/indices/documents/parseQuery.server.ts`, with examples in its test
`parseQuery.server.spec.ts`.

### Words

| Query | Finds documents with | Found |
| --- | --- | --- |
| `paard` | the word *paard* | 6,527 |
| `1680` | the number *1680* | 6,690 |
| `"wilde paarden"` | these words next to each other | 31 |
| `paard zadel` or `paard AND zadel` | both words | 374 |
| `paard OR ezel` | one of the words, or both | 6,705 |
| `paard NOT zadel` | *paard* but not *zadel* | 6,153 |
| `(paard OR ezel) zadel` | *zadel*, and *paard* or *ezel* | 381 |
| `paar*` | words that start with *paar* | 39,695 |
| `*paard*` | words with *paard* in them, anywhere | 29,989 |
| `p?ard` | `?` is one letter: *paard*, *peard*, … | 6,550 |
| `paerd~1` | words that differ one letter from *paerd* | 13,565 |
| `"paard zadel"~5` | the phrase, loosely: the words may be up to 5 positions out of place | 56 |
| `(paard zadel)~5` | both words at most 5 words apart, in any order | 68 |
| `(paard OR paerd zadel)~5` | *paard* or *paerd* at most 5 words from *zadel* | 82 |
| `/paa?rd(en)?/` | words that match a regular expression | 20,391 |

How the operators bind, from tight to loose: `NOT`, `NOT IN`, `AND`, `OR`, and then the space
between terms. So `paard OR ezel zadel` means `(paard OR ezel) AND zadel`.

### Fields

A field is written `field:value`, or `field:"value with spaces"`: without quotes only the first word
belongs to the field, so `person:jan pietersz` is `person:jan` and the word *pietersz*. Field names
don't care about capitals.

| Query | Finds documents with | Found |
| --- | --- | --- |
| `place:batavia` | *batavia* tagged as a place. Also `person:adriaan` | 184,373 |
| `place:*` | any tagged place. Also `person:*`, `event:*` | 330,770 |
| `batavia NOT IN place` | *batavia* where it is not tagged as a place. Also `NOT IN place:*` | 45,712 |
| `type:place` | any tagged place. Also `type:person`, `type:payment` and other annotation types | 330,770 |
| `placeId:GLOB2_1574` | one specific place, by its id | 1,363 |
| `title:missive` | *missive* in the title of the document | 55,624 |

The fields of the query language, with the other names they can be written with:

| Group | Fields |
| --- | --- |
| Objects and their mentions | `person:` `place:` `ship:` `organisation:` (`organization:`, `group:`) `polity:` `voyage:` |
| Properties of persons | `profession:` (`occupation:`) `status:` `identity:` (`ethnicity:`) `role:` |
| Events | `event:` |
| Thesaurus | `concept:` |
| Document metadata | `title:` `year:` (`year:1680` or `year:1680-1690`) `doctype:` `archive:` `inventory:` `settlement:` |
| English translation | `translation:( … )`, and `translation:*` for documents with a translation |

Not searched yet (task 3): `ship:`, `polity:`, the properties of persons, `concept:`,
`doctype:`, `archive:`, `year:` and `translation:`. They are understood, but find nothing, or say "This search could not be run".

### The earlier way of writing

These still work, so old links keep working.

| Query | The same as | Found |
| --- | --- | --- |
| `near(paard, zadel, 5)` | `(paard zadel)~5`. Takes more than two terms | 68 |
| `containing(type:person, adriaan)` | `person:adriaan` | 32,876 |
| `notcontaining(type:place, batavia)` | `batavia NOT IN place` | 45,712 |

### Mistakes in a query

The search reads every query, also one with a mistake, and finds what each mistake is. Task 4
shows these messages under the search bar; for now the page searches the part of the query that can
be read.

| You write | The message |
| --- | --- |
| `(paard zadel` | This bracket is not closed. |
| `"wilde paarden` | This quote is not closed. |
| `(paard NOT zadel)~5` | NOT can’t be used inside ( … )~N. Put it outside the brackets: (a b)~5 NOT c. |
| `(paard)~5` | Put at least two terms in ( … )~N to search for them near each other. |
| `translation:(pepper place:Batavia)` | “place:” can’t be used inside translation:( … ), because the translation isn’t annotated. The same for `ship:*` and `NOT IN` |
| `(title:missive zadel)~5` | “title:” is not marked in the text, so it can’t be inside ( … )~N. |
| `batavia NOT IN schip` | Put a field after NOT IN, as in batavia NOT IN place:*. |
| `year:1690-1680` | Put the earlier year first, as in year:1680-1690. |
| `*` | Add letters to the wildcard, as in slav*. |
| `paard ()` | Put a term between the brackets. |
| `near(paard zadel, 5)` | The terms of near( … ) are separated by commas. Put a comma before “zadel”, or brackets around terms that belong together. |
| `Batavia, 1680` | This comma is ignored; the words around it are searched. This is a notice: the query is searched as `Batavia 1680` |
| `1/2` or `/pa+rd` | This / is ignored. For a regular expression, put a second / after it, as in /pa+rd/. To search for a /, write \/. This is a notice: the query is searched as `1 2` or `pa+rd` |
| `Comp:s` | “Comp:” is not a field; searched as text. This is a notice: the query is searched, for the word *Comp:s* as it is written in the texts (74,920 documents) |

Good to know:

- Words are matched as whole words, without regard to capitals. A word with a wildcard or a `~`
  is the exception for now: write it in small letters. `slav*` finds 42,440 documents and `Slav*`
  none; task 3 solves this.
- A place or person picked from the suggestions is searched by its name as plain words, not by
  its id.
- `type:` with a name that is not an annotation type (for example `type:constructor`) cannot be
  run. The list says so, without naming the mistake yet.
- A word with a `*` at the start (`*paard*`) is slower to search than other words: about half a
  second for *paard*.
- To search for a character that the query language uses, put a `\` before it: `\(`, `\*`, `\:`.
