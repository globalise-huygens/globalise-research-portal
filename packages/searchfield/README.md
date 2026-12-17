# Searchfield

A CodeMirror search field that parses a lucene-like query syntax with a [Lezer grammar](src/lucene/lucene.grammar) into a query tree ([`parseQuery`](src/lucene/ast/parseQuery.ts)), and suggests entities via autocomplete. The search package turns that tree into an Elasticsearch query ([`parseQuery.server`](../search/src/indices/documents/parseQuery.server.ts)). Allowed annotation types are listed in [`annotationTypeFields`](../search/src/indices/documents/annotationTypeFields.ts).

## Query syntax

Syntax of the lucene-like query language as defined in [lucene.grammar](src/lucene/lucene.grammar).

- *word*: find the word, also in its spelling variants \
  `paard`
- *quoted phrase*: find all words in the exact order \
  `"wilde paarden"`
- *AND*: match all the words \
  `paard AND zadel`
- *OR*: match at least one of the words \
  `paard OR ezel`
- *NOT*: exclude the word or subquery after it \
  `paard NOT zadel`
- *proximity `~N`*: find the words of a phrase within `N` words of each other \
  `"paard zadel"~5`
- *group `( subquery )`*: group subqueries and their operators \
  `(paard OR ezel) AND zadel`
- *prefix `*`*: find words that start with the letters before it \
  `slav*`
- *fuzzy `~N`*: find words in which at most `N` letters can be different \
  `paerd~1`
- *regex `/.../`*: find words matching the regular expression \
  `/p[ae]+rd/`
- *boost `^N`*: make a word weigh `N` times more \
  `paard^2 zadel`
- *annotation `<type>:<word>`*: find the word inside a specific annotation type \
  `place:batavia`
- *annotation type `type:<type>`*: find anything annotated with that type \
  `type:place`
- *annotation id `placeId:<id>` or `personId:<id>`*: find the words linked to that place or person \
  `placeId:GLOB2_894`
- *field `<field>:<word>`*: find the word in that document field \
  `title:missive`
- *near `near(..., N)`*: find the words within `N` words of each other \
  `near(paard, zadel, 5)`
- *`containing` and `notcontaining`*: find a word inside or outside an annotation \
  `containing(type:person, adriaan)`
- *entity token `@{type|id|label}`*: find by a selected suggestion, written into the query by the autocomplete \
  `@{Place|https%3A%2F%2Fid.globalise.nl%2Fhdl%3A20.500.14722%2Fplace%3AGLOB2_894|Batavia}`

Note: write `AND`, `OR` and `NOT` in capitals: in small letters they are words.
