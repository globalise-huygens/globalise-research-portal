# User manual

How to search with the search page of the portal, at `/search`: a guide to the query language,
with examples, and to everything on the page that helps you write a query and read its results.

Status: complete for tasks 1 to 12 of [TASKS.md](TASKS.md), 4 December 2026. The search runs on
the documents index of 9 December 2026 (`annotated-documents.2026.12.09`), which has the English
translations and a document type for most documents. The numbers of results under "Query
language" are of that index, without spelling variants unless it says otherwise; the numbers in
the other sections are of the index before it (2 December 2026) and differ a little. A test
(`packages/search/src/manual.spec.ts`) checks that every example under "Query language" is still
read as this manual says. The search guide of the portal (the content page "Searching",
glob-portal-infomodel#124) is made from this file.

## Contents

| To learn | Read |
| --- | --- |
| How a search goes, in six steps | [Searching](#searching) |
| What you can write, on one page | [The query language at a glance](#the-query-language-at-a-glance) |
| Every part of the query language, with examples | [Query language](#query-language): [words](#words), [fields](#fields), [the earlier way of writing](#the-earlier-way-of-writing), [mistakes in a query](#mistakes-in-a-query) |
| What the bar shows while you type | [The search bar](#the-search-bar), [the card of a pill](#the-card-of-a-pill), [the query in a sentence](#the-query-in-a-sentence) |
| How to build a query without knowing how it is written | [The + menu](#the--menu), [Suggestions](#suggestions) |
| Where the results are, and what they show | [Tabs](#tabs), [The result list](#the-result-list), [Snippets](#snippets) |
| How to narrow the results down | [Filters](#filters), [add to search](#add-to-search) |
| Which spelling variants are searched | [Query expansion](#query-expansion) |
| How to share or bookmark a search | [The url](#the-url) |
| How it works on a phone, with the keyboard and with a screen reader | [On a phone](#on-a-phone), [Keyboard and screen reader](#keyboard-and-screen-reader) |
| What a message means | [When something goes wrong](#when-something-goes-wrong) |
| What the search can't do | [What the search does not do yet](#what-the-search-does-not-do-yet) |

## Searching

1. Type a query in the search bar and press Enter, or use the search button. See "The search bar"
   below for what the bar shows and does.
2. The result list shows the documents that match, ten on a page. Each result has snippets of the
   text with the matching words marked in orange. See "The result list" below for what a result shows, the
   pages and the order, and "Snippets" for what a snippet shows.
3. Click a snippet to open the document in the viewer, at the scan of the snippet, with the hit
   highlighted. The title opens the document in the viewer as well.
4. While you type, the bar suggests what it knows by that name: persons, places, ships, concepts,
   events and more. Pick one to add it to the query as a pill. See "Suggestions" below.
5. Don't know how to write something? Click the **+** at the start of the bar. See "The + menu"
   below.
6. The tabs under the bar show where else the query finds something: persons, places, ships
   and more. See "Tabs" below.
7. Under the tabs are the filters of the open tab, next to its results. See "Filters" below.

On a small screen (a phone, upright or on its side) the bar and the tabs go away while you scroll
down, to leave the screen to the results, and come back as soon as you scroll up a little or type.

The search bar is as wide as the page and **stays at the top** while you scroll through the
results, with the line under it: how your query is read, and at its end the variants of your
words that are searched too. **The row of the tabs stays under it**, with the number of results
and the buttons for their order, so you can go to another tab or another order from anywhere in
the list. The search field of the filters stays at the top of the filters.

When nothing is found, the list says "No documents found." When a search cannot be run, or gets
no answer within ten seconds, the list says so, with "Try again" to send the same search again.
A filter, the counts of the tabs and the snippets of a document say so in the same way. See
"When something goes wrong".

## The query language at a glance

A query is words, and fields that say what a word is: `place:batavia` is *batavia* where the text
tags it as a place. Everything below can be combined. "Query language" has the details.

| To find | Write | Example |
| --- | --- | --- |
| A word, also in its spelling variants | The word | `paard` |
| A word exactly as you write it | The word in quotes | `"paard"` |
| Words next to each other | A phrase in quotes | `"wilde paarden"` |
| All of several words | The words after each other, or `AND` between them | `paard zadel` |
| One of several words | `OR` between them | `paard OR ezel` |
| A word, but not another one | `NOT` before the other | `paard NOT zadel` |
| Words with some letters unknown | `*` for any letters, `?` for one letter | `slav*` · `*javaans*` · `p?ard` |
| Words that look like a word | `~1` or `~2` behind it: the letters that may differ | `paerd~1` |
| Words near each other | Brackets around them, and `~` with the number of words | `(paard zadel)~5` |
| A person, place, ship or organisation that the text mentions | `person:` `place:` `ship:` `organisation:` and a name, or pick a suggestion | `place:batavia` |
| Anything that is tagged as a place, a person, a ship, an event | The field and `*` | `ship:*` |
| Persons by their occupation, status or ethno-religious appellation | `profession:` `status:` `identity:` | `profession:koopman` |
| An event | `event:` and an event type or category | `event:Payment` |
| A concept of the thesaurus, with everything below it | `concept:` | `concept:koopman` |
| A word where it is not a place (or a person, a ship) | `NOT IN` and the field | `batavia NOT IN place` |
| Mentions near each other | Fields inside `( … )~N` | `(place:Batavia event:Payment)~5` |
| Documents by their title, year, type, archive, inventory number, settlement or language | `title:` `year:` `doctype:` `archive:` `inventory:` `settlement:` `language:` | `title:missive year:1680-1690` |

Three things to remember:

- **Write `AND`, `OR`, `NOT` and `NOT IN` in capitals.** In small letters they are words:
  `paard or ezel` searches for *paard*, *or* and *ezel*, and a note under the bar says so.
- **A field takes one word**, or more words in quotes: `person:"jan pietersz"`.
- **The line under the bar reads your query back** in a sentence. When it does not say what you
  meant, the query is not written as you meant it.

## Query language

Each query below was run against the live index on 9 December 2026 (the documents index of that
day, `annotated-documents.2026.12.09`), with the number of documents it found, without spelling variants (with them a plain word finds more). How a query is read is
tested in `packages/search/src/fields/queryLanguage.spec.ts`; how it is turned into an Elasticsearch
query is in `packages/search/src/indices/documents/compileQuery.server.ts`, with the query for each
example in its test and snapshots. That the examples of this section are read as it says is
tested in `packages/search/src/manual.spec.ts`.

### Words

| Query | Finds documents with | Found |
| --- | --- | --- |
| `paard` | the word *paard* | 6,524 |
| `1680` | the number *1680* | 6,697 |
| `"wilde paarden"` | these words next to each other, as written: without spelling variants | 31 |
| `"wilde paarden"~1` | these words with at most one other word between them | 37 |
| `paard zadel` or `paard AND zadel` | both words | 373 |
| `paard OR ezel` | one of the words, or both | 6,703 |
| `paard NOT zadel` | *paard* but not *zadel* | 6,151 |
| `(paard OR ezel) zadel` | *zadel*, and *paard* or *ezel* | 380 |
| `paar*` | words that start with *paar* | 39,690 |
| `*paard*` | words with *paard* in them, anywhere | 29,980 |
| `p?ard` | `?` is one letter: *paard*, *peard*, … | 6,547 |
| `paerd~1` | words that differ one letter from *paerd*. `~2` is two letters, and the most | 13,587 |
| `gouverneur-generaal` | the parts of a word with a hyphen next to each other, as `"gouverneur generaal"` | 67,223 |
| `"paard zadel"~5` | the phrase, loosely: the words may be up to 5 positions out of place, so also in another order | 54 |
| `(paard zadel)~5` | both words at most 5 words apart, in any order | 66 |
| `(paard OR paerd zadel)~5` | *paard* or *paerd* at most 5 words from *zadel* | 80 |
| `/paa?rd(en)?/` | words that match a regular expression | 20,395 |
| `paard^2 zadel` | both words; *paard* counts twice as much for the order by relevance. The number behind `^` can be any number, also `^0.5` | 373 |

- **How the operators bind**, from tight to loose: `NOT`, `NOT IN`, `AND`, `OR`, and then the space
  between terms. So `paard OR ezel zadel` means `(paard OR ezel) AND zadel`. Brackets say it
  without doubt.
- **The operators are written in capitals.** `paard or ezel` is three words that must all be
  found; the line under the bar reads it back as "“paard”, “or” and “ezel”", and a note says
  what to write. The same for `and` and `not`.
- **A plain word is also searched in its spelling variants** (see "Query expansion"). A word in
  quotes, a word with a wildcard or a `~`, and the value of a field are searched as written.
- **Numbers are words**: `1680` finds the number in the text. For documents of a year, use
  `year:1680`.
- **A word with a hyphen or another sign in it** (`gouverneur-generaal`, `p=r`) is searched as
  its parts next to each other: the index splits a word there.
- **The number behind `( … )~` and `"…"~`** is 1000 at most.

### Fields

A field is written `field:value`, or `field:"value with spaces"`: without quotes only the first word
belongs to the field, so `person:jan pietersz` is `person:jan` and the word *pietersz*. Field names
don't care about capitals. A value in brackets is each of its parts: `settlement:(Ternate OR Ambon)`.

| Query | Finds documents with | Found |
| --- | --- | --- |
| `place:batavia` | *batavia* tagged as a place | 185,096 |
| `person:"Hendrick Swaardecroon"` | this name tagged as a person | 132 |
| `ship:mijdrecht` | *mijdrecht* tagged as a ship or another object that people made | 64 |
| `role:koopman` | *koopman* tagged as a person: the word itself, in any role | 28,075 |
| `profession:koopman` | a person tagged with the occupation *koopman* or a narrower one (*opperkoopman*, …) | 148,782 |
| `profession:"Military occupations"` | any military occupation | 201,619 |
| `status:weduwe` · `identity:Chinees` | a person tagged with this status, or this ethno-religious appellation | 27,837 · 2,426 |
| `concept:koopman` | the thesaurus concept, wherever the index uses it | 151,372 |
| `event:Payment` | a payment. The event types are listed below | 130,034 |
| `event:"Possession, trade, finances"` | any event of this category | 300,835 |
| `polity:Siam` | a place mention with one of the names of the polity: *Siam*, *Ayutthaya*, … (see below) | 11,277 |
| `origin:javaan` · `origin:*chine*` · `origin:*` | a word that is named after a place: *Javaan*, *Chineesen*, *boeginees* (see below) | 5,667 · 50,553 · 264,412 |
| `place:*` · `ship:*` · `event:*` | any tagged place, ship or object, event. Also `person:*`, `organisation:*`, `voyage:*` | 331,839 · 325,641 · 324,851 |
| `(place:Batavia event:Payment)~5 year:1680-1690` | Batavia as a place within 5 words of a payment, in a document of those years | 722 |
| `(profession:koopman place:Batavia)~5` | a merchant within 5 words of Batavia | 6,552 |
| `batavia NOT IN place` | *batavia* where it is not tagged as a place. Also `NOT IN place:*` | 15,739 |
| `title:missive` | *missive* in the title of the document | 55,812 |
| `year:1680` · `year:1680-1690` | a document whose dates overlap the year or years | 1,105 · 22,863 |
| `settlement:Ternate slav*` | a document from Ternate with a word that starts with *slav* | 2,301 |
| `doctype:letter` | a letter, or a type of letter below it in the thesaurus. 292,250 of the 337,830 documents have a document type | 181,542 |
| `inventory:1053` · `archive:"kamer zeeland"` | a document of this inventory, or with these words in the description of its archive | 305 · 142,406 |
| `settlement:*` · `doctype:*` | a document that has a settlement, a document type | 226,263 · 292,250 |
| `language:French` · `language:fra` | a document in French: by the English name of the language or by its code | 1,700 · 1,700 |
| `language:French NOT language:Dutch` | a document in French that is not also in Dutch | 102 |
| `translation:(pepper cloves)` | *pepper* and *cloves* in the English translation of the document (see "Snippets") | 17,387 |
| `translation:((pepper cloves)~5) place:Batavia` | *pepper* within 5 words of *cloves* in the translation, and Batavia tagged as a place in the original | 2,192 |
| `translation:*` | a document that has a translation: all but 1,090 | 336,740 |

Every field of the query language:

| Field | Also written | Finds documents with | Example |
| --- | --- | --- | --- |
| `person:` | | a person mentioned in the text | `person:adriaan` |
| `profession:` | `occupation:` | a person with this occupation, or a narrower one | `profession:koopman` |
| `status:` | | a person with this status, or a narrower one | `status:weduwe` |
| `identity:` | `ethnicity:` | a person with this ethno-religious appellation: how the Company labelled an ethnic or religious group. These are the terms of the Company, not how people saw themselves | `identity:Chinees` |
| `role:` | | these words inside a tagged person, whatever they are: a name, an occupation, a title | `role:koopman` |
| `place:` | | a place mentioned in the text | `place:Batavia` |
| `origin:` | | a word that is named after a place: *Javaan*, *Chinees*, *Bengaals* | `origin:javaan` |
| `country:` | | no documents: the places that are in this country of today, on the Places tab | `country:Indonesia` |
| `polity:` | | a place mention with a name of this polity, its dynasties or its rulers | `polity:Siam` |
| `ship:` | | a ship mentioned in the text, or another object that people made | `ship:mijdrecht` |
| `voyage:` | | these words inside a tagged voyage | `voyage:retour` |
| `organisation:` | `organization:`, `group:` | an organisation mentioned in the text | `organisation:compagnie` |
| `event:` | | an event of this type or category | `event:Payment` |
| `concept:` | | this concept of the thesaurus, or a narrower one, wherever the data uses it | `concept:koopman` |
| `scheme:` | | no documents: the concepts that are in this scheme of the thesaurus, on the Concepts tab | `scheme:occupations` |
| `collection:` | | no documents: the concepts that are in this collection of the thesaurus, on the Concepts tab | `collection:ritual` |
| `title:` | | these words in the title of the document | `title:missive` |
| `year:` | | dates that overlap this year, or these years | `year:1680-1690` |
| `doctype:` | `documenttype:` | this type of document | `doctype:letter` |
| `archive:` | | these words in the description of the part of the archive it is in | `archive:"kamer zeeland"` |
| `inventory:` | `inventoryNumber:` | this inventory number | `inventory:1053` |
| `settlement:` | | this settlement as the place it was sent from, alone or with another settlement | `settlement:Ternate` |
| `language:` | | this language, by its English name or its code of three letters (ISO 639-3). 335,654 of the 337,830 documents are Dutch; a document can have more than one language | `language:French` |
| `translation:` | | these words in its English translation, between brackets, and `translation:*` for a document that has a translation. The words are searched as written: no spelling variants, and *peppers* is not *pepper*. See "Snippets" for what a result shows | `translation:(pepper cloves)` |

The fields from `person:` to `event:` are about what is tagged in the text, so they can be inside
`( … )~N` and after `NOT IN`; so can `concept:`. The fields from `title:` on are about the
document as a whole. On the other tabs a field is searched in the records: see "Tabs".

Three fields are about the records of one tab, and about no document: `country:` (the places),
`scheme:` and `collection:` (the concepts). They are what the **+** of the filters *Country*,
*Concept scheme* and *Collection* writes. With one of them in the query the Documents tab shows
"–" and says why, as every tab does for a field that is not about what it holds. A country is
its English name as a whole (`country:"Sri Lanka"`, or `country:ind*`); a scheme or a collection
is found by the words of its label (`scheme:occupations`).

How the fields are searched:

- **Persons, places, ships, organisations.** A typed value is the words inside an annotation of
  that kind. A place that was picked from the suggestions is found by its id, so in every spelling.
  A picked person, ship or organisation has no id in the text: it is found by every spelling of its
  record, inside an annotation of its kind.
- **Origins.** `origin:` finds the words that are named after a place: a people (*Javaan*,
  *Chineesen*), but also where goods or a ship are from (*Bengaalse*), and possessives
  (*Java's*). The data tags them as one kind and links them to the place; what the word is
  about (a person, cloth, a ship) is not in the data. Pick a place after `origin:` for every such
  word of that place: *Java* finds *Javaan*, *Javanen*, *Javaans*. `place:` with the same place
  finds these words too, and the mentions of the place itself.
- **Occupations, statuses, identities, concepts, document types.** The value is looked up in the
  thesaurus by its labels, in any language. A concept whose label is exactly the value goes first:
  `profession:koopman` is the merchant, not every "koopman van …". Narrower concepts are included.
  A value that the thesaurus doesn't have finds nothing.
- **Polities** aren't tagged in the text. `polity:Siam` finds the place mentions with any name of
  the polities called Siam, and a line above the results says so.
- **Events.** An event type or a category, by its English name (the categories also in Dutch):

  | Category | Dynamic events | Static events |
  | --- | --- | --- |
  | Movement & transport | Voyage, Movement | Presence at a place |
  | Possession, trade, finances | Acquisition, Declared acquisition, Payment, Purchase, Production | Possession, Obligation |
  | Communication & meetings | Correspondence, Speech act | |
  | Relations, employment, leadership | Agreement, Entering service, Leaving service, Exercise of authority, Act of authority | Relationship, Promise |
  | Conflict & violence | Attack | |
  | Improvement & deterioration | Destruction, Intentional destruction, Damage, Transformation, Internal change | Internal state |
  | (no category) | Symbolic act, Other event | |

  The categories are the seven of the [event ontology](/content/event-ontology). The seventh,
  *Coercion, control, punishment*, has no event types in the index yet, so it finds nothing. The
  event types are those of an earlier version of the ontology: the index does not hold its
  classes of today yet, so each type is in the category that fits it best.
- **Document metadata** is about the whole document, so it can't be inside `( … )~N` or after
  `NOT IN`. `settlement:` and `inventory:` take the value as it is, regardless of capitals, or with
  a wildcard (`settlement:java*`). A wildcard of `settlement:` stands for letters of one
  settlement: `settlement:b*n` is Bengalen and Banjarmasin, also for a document that was sent
  from one of them and another settlement. `archive:` finds its words anywhere in the description.
  `language:` takes the English name of a language (`language:Latin`, `language:"Literary
  Chinese"`) or its code (`language:lat`); the Language filter lists the languages there are. A
  wildcard fits the name or the code: `language:Fren*` is French, `language:p*` is Portuguese
  and Persian.
- **`field:*`** is "any": any annotation of the kind, or for metadata any document with a value.
  `profession:*`, `status:*` and `identity:*` are any person mention. `polity:*` and `concept:*`
  can't be searched.

### The earlier way of writing

These still work, so old links keep working.

| Query | The same as | Found |
| --- | --- | --- |
| `near(paard, zadel, 5)` | `(paard zadel)~5`. Takes more than two terms | 66 |
| `containing(type:person, adriaan)` | `person:adriaan` | 36,636 |
| `notcontaining(type:place, batavia)` | `batavia NOT IN place` | 15,739 |
| `type:place` | `place:*`: any tagged place. Also `type:person`, `type:event`, … | 331,839 |
| `placeId:GLOB2_894` | The place with this id: now a place that you pick from the suggestions | 194,614 |

`personId:` with the id of a concept is read in the same way. A suggestion that you picked is
written in the address of the page as `@{field|id|label}`; see "Copy and paste" under "The search
bar".

### Mistakes in a query

The search bar reads every query, also one with a mistake, and says what each mistake is, under the
bar (see "The search bar"). A query with an error is not searched. That also holds for a query with
an error in the address of the page: the bar shows the message and the result list says "This query
has an error, so it is not searched. Correct it in the search bar and press Enter." A search that
the search server works on for more than eight seconds stops with "This wildcard is too broad to
search quickly; add more letters." (or, without a wildcard, "This search takes too long. …"), in
the result list. See "When something goes wrong" for the other messages of the page.

The messages marked as a notice are notes: the query is searched.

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
| `/.*/` | Add letters to the regular expression, as in /pa+rd/. |
| `paard ()` | Put a term between the brackets. |
| `near(paard zadel, 5)` | The terms of near( … ) are separated by commas. Put a comma before “zadel”, or brackets around terms that belong together. |
| `Batavia, 1680` | This comma is ignored; the words around it are searched. This is a notice: the query is searched as `Batavia 1680` |
| `1/2` or `/pa+rd` | This / is ignored. For a regular expression, put a second / after it, as in /pa+rd/. To search for a /, write \/. This is a notice: the query is searched as `1 2` or `pa+rd` |
| `event:feest` | “feest” is not an event type or an event category. |
| `polity:*` | “polity:*” can’t be searched. Give “polity:” a value, as in polity:Mataram. |
| `type:constructor` | “constructor” is not an annotation type. |
| `settlement:Ternate~1` | “settlement:” takes a word, a phrase or a word with a wildcard, not “Ternate~1”. The same for occupations, concepts, events and polities |
| `polity:(siam NOT mataram)` | NOT can’t be used inside “polity:( … )”. Put it outside the brackets, as in polity:a NOT polity:b. The same for persons, places, ships and organisations |
| `doctype:letter NOT IN place` | “doctype:” is not marked in the text, so it can’t be before NOT IN. |
| `timmerman~5` | A word can differ 2 letters at most: write ~1 or ~2. |
| `(peper nagelen)~1001` | Words can be 1000 words apart at most. |
| `peper^5000` | A boost can be 1000 at most, as in peper^2. |
| `paard or ezel` | “or” is searched as a word. For either of two terms, write OR in capitals. This is a notice: the three words are searched |
| `paard and zadel` | “and” is searched as a word. Terms next to each other are all searched already; the operator is AND in capitals. A notice |
| `paard not zadel` | “not” is searched as a word. To leave a term out, write NOT in capitals. A notice |
| `peper -nagelen` | The - before “nagelen” is ignored: the word is searched. To leave it out, write NOT nagelen. This is a notice: other search engines read `-nagelen` as "not nagelen", this one does not. The same for a `+` before a word. A number keeps its sign: `-5` |
| `peper // nagelen` | This // is ignored; the words around it are searched. This is a notice; a pasted address such as `http://…` gets it too |
| `12/3/1700` | “/3/” is read as a regular expression. To search for a /, write \/. This is a notice: write `12\/3\/1700`, or the three numbers apart |
| `Comp:s` | “Comp:” is not a field; searched as text. This is a notice: the query is searched, for the word *Comp:s* as it is written in the texts (74,920 documents). The same for `header:` and `margin:`: the headers and margins of a page can't be searched separately |

Good to know:

- Words are matched as whole words, without regard to capitals, also with a wildcard or a `~`
  and in a regular expression: `Slav*` finds what `slav*` finds, and `/Bata.ia/` what
  `/bata.ia/` finds.
- A regular expression that the search server can't read (`/[/`) is not caught by the bar: the
  result list says "This search could not be run. Check the query, or try again."
- A wildcard or a `~` on a word with a hyphen (`gouverneur-gen*`) finds nothing: the index has
  the two parts as two words. Search for the part (`gen*`), or for the parts near each other:
  `(gouverneur gen*)~1`.
- A word of only punctuation (`peper - nagelen`) is left out, also inside `( … )~N`.
- A pill can have a wildcard: `polity:Matar*`, `settlement:java*`, `profession:koop*`.
- `ship:` is every object that people made, not only ships: the index has one kind of annotation
  for both.
- A word with a `*` at the start (`*javaans*`) is slower to search than other words: about half a
  second.
- To search for a character that the query language uses, put a `\` before it: `\(`, `\*`, `\:`.

## The search bar

The bar shows how it reads your query while you type.

- **An empty bar** says "Search the archives. Press + to see search options". The bar is a
  white field, as the fields of the viewer are.
- **Colours.** Each part of a query has its own look: words are black, `"phrases"` dark green,
  `AND` `OR` `NOT` `NOT IN` bold and brown, the name of a field (`person:`) teal, the
  wildcards `*` and `?` red, and the markers `~1`, `~5` and `^2` olive.
- **Pills.** A suggestion that you picked is a pill: one token with the icon and the colour of its
  type (person, place, ship, organisation, polity, concept, event), in the letters of the text
  around it. The cursor steps over a pill, never into it. Backspace removes the whole pill, and
  so does its ✕. A pill is always one line: a name that is longer than the bar is cut off with
  "…". Point at a pill to see its type and its whole name. **Click a pill** to see what it
  refers to and to change it: see "The card of a pill" below.
- **An AND that you did not type.** Terms next to each other must all be found. The bar shows
  this with **AND** between them, and **NEAR** inside `( … )~N`, in the look of the operators
  that you type yourself. These words are not part of your query:
  you can't select or delete them, and they are not copied. They show how the bar split the query:
  in `person:jan pietersz` the AND stands after *jan*, so only *jan* belongs to `person:`. Write
  `person:"jan pietersz"` for both.
- **The query in a sentence.** Under the bar, one line says in plain words what your query asks
  for: `(place:Batavia event:Payment)~5 year:1680-1690` reads "Documents with “Batavia” (as a
  place) within 5 words of a payment, from 1680–1690". See "The query in a sentence" below.
- **Problems.** What is wrong with a query is underlined in the bar, with the message under the
  bar: red for an error, orange for a note. A message appears when you stop typing or press Enter,
  and disappears as soon as the problem is solved. With an **error** the search is not run: the
  results of your search before stay where they are until the error is fixed. With a **note** the
  query is searched, in the way the note says. The messages are listed under "Mistakes in a query".
- **Copy and paste.** A copied query is the query as it is written. A pill is copied as its text,
  `@{person|…|Hendrick Swaardecroon}`; paste that text into the bar and it is the pill again.
- **A long query** runs on to the next line, and the bar grows with it.

| Key or button | What it does |
| --- | --- |
| Enter, or the search button | Search |
| Ctrl+Z (⌘Z on a Mac), or the undo button | Undo the last edit |
| Ctrl+Y (⇧⌘Z on a Mac), or the redo button | Redo it |
| Escape, or the ✕ button | Clear the bar. Undo brings the query back. While suggestions or the + menu are open, Escape closes those first: the suggestions, then the menu, then the bar is cleared |
| The + button | Open and close the menu of everything you can search with. See "The + menu" |
| A click on a pill, or Alt+↓ (⌥↓ on a Mac) with the cursor next to it | Open the card of the pill. See "The card of a pill" |
| Tab, Shift+Tab | To the buttons after the bar, and back |
| The back button of the browser | The query before, with its results |

On a narrow screen the buttons are in one menu behind the bar, under the magnifying glass. For a
screen reader the bar is the text box "Search the archives", described by the sentence under it,
and the messages under it are read out when they appear. See "On a phone" and "Keyboard and screen
reader".

### The card of a pill

Click a pill, and a small card opens under the bar. With the keyboard: put the cursor right
after the pill (or right before it) and press Alt+↓.

- **What the pill refers to.** The kind of thing (Person, Place, Occupation, …), and the small
  card of its record, as elsewhere in the portal: its name in the reference data, other names,
  dates or a definition, and for a concept its scheme and the concepts above it. The name and
  the arrow next to it open the full object card. The name can differ from the pill: the pill
  has the name you picked, the card the preferred name of the record.
- **Two ways to search it**, as two buttons; the white one is how the bar searches now.
  - *This person* (or place, occupation, …): only this record, however it is written in a text.
    For a concept: the concept and every concept below it. This is the pill.
  - *Any person whose name contains “Hendrick Swaardecroon”*: every person with these words in
    the name, not only this one. The pill becomes text, `person:"Hendrick Swaardecroon"`.
  The card stays open, so you can switch back and forth and read under the buttons what each
  finds. Nothing is searched until you press Enter in the bar.
- **To remove a pill**, use its ✕ or Backspace; the card has no button for it.
- **Close** the card with Escape or a click next to it. When the card changed the query, the
  cursor is in the bar behind what it wrote: press Enter to search.

| Pill | Card | The other way |
| --- | --- | --- |
| *Hendrick Swaardecroon* (person) | Person · Henricus Zwaardecroon · also called … | `person:"Hendrick Swaardecroon"` |
| *Batavia* (place) | Place · Jakarta · alt label Batavia, … | `place:Batavia` |
| *merchant (voc)* (occupation) | Occupation · its definition, scheme and broader concepts | `profession:"merchant (voc)"` |
| *Deel II Kamer Zeeland* (from the Archive filter) | Archive · the name only: it has no record | `archive:"Deel II Kamer Zeeland"` |

Good to know:

- Once the card is closed, text is text: `person:"Hendrick Swaardecroon"` has no card. To get
  the pill back, use undo: each switch is one step.
- A value that you typed yourself, such as `person:adriaan`, has no card either. It already is
  "any person whose name contains *adriaan*".
- When the record of a pill can't be read, the card says so; the buttons still work.
- To search **another** person or concept in its place, remove the pill and pick the other one
  from the suggestions.

### The query in a sentence

The line under the bar reads your query back, so that you can check that the bar understood it
as you meant it. It follows the bar: it changes a moment after you stop typing, and with every
item that you click in the + menu, before you search.

- **What you wrote is in quotes**; the other words say how it is searched.
- **A word that you typed after a field** is that word inside a tagged mention: `place:batavia`
  reads "“batavia” (as a place)". **A suggestion that you picked** is the record, in every
  spelling: the pill of Jakarta reads "the place “Jakarta”".
- **Brackets** are kept where they say what belongs together, and what must not be found comes
  last, after "but not".
- **"Any" of a property of persons** (`profession:*`, `status:*`) reads "any person": that is
  what it finds, every tagged person.
- **The line is about the documents**, so it is there on the Documents tab. The other tabs
  search the same query in the names and the fields of their records (see "Tabs").
- **A query with an error has no line**: it is not searched. The message under the bar says
  what to correct.

| You write | The line says |
| --- | --- |
| `peper nagelen` | Documents with “peper” and “nagelen” |
| `peper OR nagelen` | Documents with “peper” or “nagelen” |
| `peper NOT nagelen` | Documents with “peper”, but not “nagelen” |
| `(peper OR nagelen) AND Banda` | Documents with (“peper” or “nagelen”) and “Banda” |
| `"prins eugenius"` | Documents with the exact phrase “prins eugenius” |
| `slav*` | Documents with words starting with “slav” |
| `timmerman~1` | Documents with words like “timmerman” (at most 1 letter different) |
| `person:jan pietersz` | Documents with “jan” (as a person) and “pietersz” |
| the pill of Hendrick Swaardecroon | Documents with the person “Hendrick Swaardecroon” |
| `ship:*` | Documents with any ship |
| `event:Payment` | Documents with a payment |
| `profession:koopman` | Documents with the occupation “koopman” |
| `batavia NOT IN place` | Documents with “batavia” (not as a place) |
| `(peper nagelen)~5 Banda` | Documents with “peper” within 5 words of “nagelen”, and “Banda” |
| `title:missive year:1700` | Documents with “missive” in the title, from 1700 |
| `doctype:letter settlement:Ternate slav*` | Documents with the document type “letter”, the settlement “Ternate” and words starting with “slav” |

## The + menu

The **+** at the start of the bar opens the query builder, under the bar: everything you can
search with. Click an item and it is written in the bar, with the cursor where its value goes.
You see how a query is written while you put it together.

| Group | Items | What they are |
| --- | --- | --- |
| Keywords | `"exact phrase"` · `"loose phrase"~1` · `* any letters` · `? one letter` · `similar~1` | How words are matched, anywhere in the text |
| Combine | `AND` · `OR` · `NOT` · `( )` · within N words · not as a … | How keywords and mentions go together |
| Mentions | Person · Place · Ship · Organisation · Event · Concept | What is tagged in the text. A thing opens a second level with its fields, the ways to search it, and its values |
| Document metadata | `title:` `year:` `doctype:` `archive:` `inventory:` `settlement:` `language:` | What is known about a document as a whole: its title, dates, type, place in the archive, settlement and language |
| Translation | `translation:( … )` | Words in the English translation of a document |

- **Point at an item** (or move to it with the keyboard) and the line under the groups says
  what it does, with an example. **Click the example** ("Try `place:Batavia`") to search for
  it: it takes the place of your query. The back button of the browser brings your query back.
- **The menu stays open** while you build, so you can click the next item. A search closes
  it, and so does the + (now a ✕).
- **Every click is one step of undo**: the undo button, or Ctrl+Z, takes the last item back.
- **ⓘ Search guide**, at the top of the menu, opens the page about searching in a new tab.
- Point at the heading of a group for what the group is for.
- **The suggestions of the bar open under the menu** while the menu is open, so that you see
  both: click *Person*, type a name, and pick a person from the list under the menu.
- **The menu folds while you type a value.** After `person:`, as soon as you type a letter, the
  groups become one line that says where you are ("Keywords · Combine · **Mentions › Person** ·
  …"). The second level stays: the fields of the person and the ways to search. The suggestions
  are right under it. Pick a suggestion, or take the value away, and the menu unfolds; so does
  a click on **Build a search**. Typing plain words leaves the menu open: its items (AND, OR,
  a phrase) are for those. While folded, the line that explains an item is not shown.

**The second level.** Click a thing, such as **Person**: `person:` is written in the bar, and
under the groups the menu shows what belongs to persons. **Click the thing again to give it
up**: its second level closes, and `person:` goes from the bar as long as it has no value. Or
click another thing, such as *Place*, which takes its place.

| Line | What it has |
| --- | --- |
| Person | The fields of persons: `person:` `profession:` `status:` `identity:` `role:`. Click one to write it; it takes the place of `person:` as long as that has no value. Place has `place:` `origin:` `polity:`, and Ship has `ship:` `voyage:` |
| Search for | The ways to search a mention, each as it is written. **A known person** (`person:`): type a name and pick a suggestion, for one person in every spelling. **Any person** (`person:*`): everything that is tagged as a person. **A word in person mentions** (`person:*…*`): type a word between the stars, for every person mention with that word in it, whoever it is |
| Pick one | For a field with a hierarchy (`event:`, `profession:`, `status:`, `identity:`, `concept:`, `doctype:`): its values as a tree. A value with a › opens the values below it in the next line; "All of …" picks the whole group. A value is written in the bar: an event as `event:Payment`, a concept as a pill |

A keyword is searched in all of the text; a mention in one of the three ways above. Those are
the four ways to search, and Combine works on all of them.

- For a field with a tree, the bar does not list suggestions when you click it: pick from the
  tree, or start typing and the suggestions come.
- Hold the pointer on a value of the tree for the number of documents (and persons) that a
  search for it finds.
- **Events are dynamic or static.** A category of events lists its dynamic events first, which
  change a situation (*Payment*, *Purchase*), and after a line its static events, the situations
  that hold for some time and that the dynamic ones lead to (*Possession*, *Obligation*,
  *Presence at a place*). Point at "dynamic" or "static" for what it means. In the suggestions of
  the bar a static event says so. The [event ontology](/content/event-ontology) explains the
  two kinds; the index has the 28 event types of an earlier version of it, so the names of the
  events differ from that page until the index is renewed. The categories are those of the page.
- The tree lists the six event categories that the index has events for; the two event types
  without a category (*Symbolic act*, *Other event*) are found by typing after `event:`.
- A click on something that is no thing, such as `AND` or `title:`, closes the second level.

**The items of Combine and Keywords work on what you select.** Select a part of your query with
the mouse or with Shift and the arrow keys, then click:

| Item | With a selection | With nothing selected |
| --- | --- | --- |
| within N words | Puts `( … )~5` around it, with the 5 selected: type another number to change it | Writes `( )~5` with the cursor between the brackets |
| `"loose phrase"~1` | Puts `" … "~1` around it, with the 1 selected | Writes `""~1` with the cursor between the quotes |
| not as a … | Writes `NOT IN` after it, and lists what the text can be tagged as: pick Place for `batavia NOT IN place` | The same, after the term at the cursor. In an empty bar: `NOT IN` with the cursor before it, for the word |
| `NOT` | Writes `NOT` before it, with brackets around more than one term: `NOT (zadel mast)` | Writes `NOT` for the term that you type next |
| `OR`, `AND` | Writes it between the terms: *paard ezel* becomes `paard OR ezel`. After a single term: `paard OR`, for the next term | Writes it for the term that you type next |
| `( )`, `"exact phrase"` | Puts the brackets or the quotes around it | Writes both, with the cursor between them |
| A thing or a field, such as Place or `title:` | Makes the selection its value, and opens the suggestions for it. More than one word gets quotes (`place:"goede hoop"`), anything else brackets (`place:(ternate OR ambon)`) | Writes `place:` |
| `* any letters`, `? one letter`, `similar~1` | Writes it right after the selection: after its last word | Writes it right where the cursor is: after *slav* it makes `slav*` |

Good to know:

- An item is written after the word that the cursor is in, never in the middle of it. Between
  brackets it is written where the cursor is.
- Clicked the wrong field? Click another item: it takes the place of a field that has no value
  yet. Quotes, brackets and `*` don't: they are written after the colon, as its value
  (`place:*` is any place).
- A field that you put in front of a word takes that word as its value until you type one:
  `title:` before *zadel* reads as `title:zadel`.
- `year:`, `title:` and the other fields of Document metadata say something about the whole
  document, so they can't be inside `( … )~N`. With the cursor between such brackets, the menu
  writes them after the brackets.
- After `NOT IN` the bar lists the kinds of things that are tagged in the text: Person, Place,
  Origin, Ship, Organisation, Voyage, Event. That also works when you type `NOT IN` yourself.

**Build a query by clicking**, for example the payments near Batavia in 1680–1690:

1. Click **+**, then **within N words**: the bar has `( )~5`.
2. Click **Place**, type `batavia` and pick *Jakarta* (Batavia is one of its names).
3. Click **Event**, open *Possession, trade, finances* in the tree under the groups, and click *Payment*.
4. Click `year:` and type `1680-1690`. The bar has
   `(`*Jakarta*` event:Payment )~5 year:1680-1690`.
5. Press Enter.

| Key | What it does |
| --- | --- |
| Enter or Space on the + | Open the menu, with the first item selected; or close it |
| ← → | The item before and after |
| ↑ ↓ | The item above and below, also into the second level and through the lines of a tree |
| Enter or Space on an item | Write it in the bar. The cursor is in the bar then, for its value. On a value of a tree with a ›: open or close what is below it |
| Tab | From the item to its example ("Try …"), where Enter searches it, and on to the rest of the page. Shift+Tab goes back to the item. From the bar, Tab goes past its buttons and the link to the search guide to the items |
| Escape | In the menu: close it and go back to the bar. In the bar: close the suggestions, then the menu, then clear the bar |

## Suggestions

Type two letters or more and the bar lists what the reference data knows by that name, about a
third of a second after you stop typing. Pick a suggestion with the arrow keys and Enter or Tab, or
with a click: it becomes a pill, which finds that person, place or concept in every spelling.

**For a word**, such as `swaard`:

- The first line is always your own text: "Search for the word “swaard”". It is selected, so Enter
  searches as before. Go down the list to pick something else.
- Then the groups that have a match: Persons, Places, Ships, Organisations, Polities, Concepts,
  Events, Document titles. A group without a match is not shown.
- Each suggestion says how many documents a search for it finds. The ones found in the most
  documents come first, so *Hendrick Swaardecroon* (266 documents) is above namesakes with a few.
- Under the persons, places and other names: "Any person whose name contains “swaard”", for every
  person with that word in a name, as `person:swaard`.
- A suggestion shows its preferred name, with the name that matched next to it when that is
  another one: `batav` gives *Jakarta*, with *Batavia* next to it. Records with the same name, such
  as ships, have their id next to them.

**More suggestions.** A group lists three suggestions, and the list after a field (`person:jan`)
ten. When there can be more, the last line of the list is **Show more suggestions**: pick it, with
a click or with Enter, for a list three times as long (30 after a field), and once more for 90.
The list scrolls in its own frame, and goes on at the line where the shorter list ended. A
longer list is made from three times as many records, so a name that is found in more documents
can come in above the ones you saw. Typing more letters narrows the list down, and is the way to
a name that is not among the first 90.

**Names with spaces** work: `hendrick swaa` keeps narrowing to *Hendrick Swaardecroon*. When your
words together are no name, the suggestions are for the last word: in `peper swaard` they are for
*swaard*, and only that word becomes the pill. Escape closes the list and leaves your words as
plain words; so does typing on when nothing matches.

**For the name of a field**: type `person`, `ship` or `event` and the list offers the field
(`ship:`), "Any ship" (`ship:*`), and for persons the ways to search them: by name, by occupation,
by status and by ethno-religious appellation.

**After a field**, such as `person:`, `profession:`, `concept:`, `event:` or `settlement:`, only
the suggestions of that field are listed. Before you type a value the first line says "Type a
value for “person:”": Enter never writes something you did not choose. A field without suggestions,
such as `year:`, has no list.

**After `NOT IN`** the list is what a word can be tagged as: Person, Place, Origin, Ship,
Organisation, Voyage, Event. Pick Place and `batavia NOT IN ` becomes `batavia NOT IN place`.

**Where there are no suggestions**: inside a phrase in quotes, in the middle of a word, and for a
word with a wildcard or a `~`. After such a part of the query the suggestions go on:
`ship:* batav` suggests for *batav*.

**Concepts and events have a hierarchy**, and the list shows it:

- A concept has its English name, with the Dutch name and the place where it sits under it:
  *merchant (voc)*, "koopman (voc) · occupations by activity group › commerce and finance ›
  commerce › merchant". A concept that sits in more places shows two of them, and how many more.
- A concept also says how many persons have it, next to the documents.
- Under the matches is a **tree** around the best match, "Where “carpenter” sits": the concepts
  above it, each a step further in than the one before, the concept itself with a bar in front
  of it, and a step further in the concepts below it. Each line has its counts. Pick a line
  higher in the tree to search the whole group: a concept finds everything below it.

  ```text
  WHERE “CARPENTER” SITS
  occupations by activity group
     artisans and craftspeople
        crafts by material
         ▌ carpenter
              ship carpenter
              master carpenter
              house carpenter
  ```
- A suggestion with a › at the end has concepts below it. Click the ›, or press →, to see the
  tree around that one. Press ← for the tree around the one above it. Every line can be picked.
- A concept that sits in more than one place has its other places first, and the one it is
  shown under right above it.
- After `profession:`, `status:`, `identity:`, `doctype:` or `concept:` without a value, the list
  starts at the top of the hierarchy. After `event:` it lists the event categories; open a
  category for its event types.
- Events can be found by their Dutch name: `betaling` offers "Event: Payment", and its category
  "Event: Possession, trade, finances".
- A concept that no document and no person has is not listed, because a search for it finds
  nothing. Only after `concept:` it is, marked "thesaurus only".

| Key | What it does in the list |
| --- | --- |
| ↓ ↑ | Move through the list |
| Enter, Tab, or a click | Pick the selected suggestion. On the first line: search |
| → | Open what is below the selected concept or event |
| ← | Go a level up |
| Escape | Close the list. A second Escape clears the bar |

Good to know:

- The number of documents is for the Documents results. It is counted in the way the search itself
  searches, so it is what you get.
- Of the many persons with a common name such as *jan*, the list picks the ones that the reference
  data knows most about, and of those the ones that are found most. A person who is often
  mentioned but has a bare record can be missing; type more of the name, or type `person:` first,
  which looks at more of them.
- A record can be listed with "0 documents": it is in the reference data, and no document mentions
  it by a name the search knows.
- Type accented letters as they are written: `perzië` finds *Perzië*, `perzie` does not.
- Words in the text itself (not names) have no suggestions.

## Tabs

One query searches everything at once. The tabs under the search bar show what it found per
type. They are one row of buttons, as "Scan | Text" in the viewer: the open tab is white and has
its icon, its name and its number of results ("Persons (47)"); the other tabs are grey and have
their icon and a rounded number ("(~ 45k)" for 44,736; a number below a thousand is not
rounded). Hold the pointer on a tab for its name and its exact number. Under the tabs is
everything that belongs to the open one: its filters and its results.

| Tab | What it lists | What the query searches there |
| --- | --- | --- |
| Documents | The documents of the archives, with snippets | The text and its annotations, as described under "Query language" |
| Persons | The persons of the reference data | Their names; `person:`, `profession:`, `status:`, `identity:`, `concept:`, `place:` (the persons with that place or a place within it), `polity:` (its rulers and subjects), `year:` |
| Places | The places | Their names; `place:` (a picked place: that place and the places within it), `country:` (the places in that country of today), `polity:` (the places with a name of the polity), `concept:` (the places of that type) |
| Ships | The ships | Their names; `ship:`, `place:` (the ships with that place or a place within it, also as a departure or an arrival), `person:` and `organisation:` (their owners), `concept:` (the ships of that type), `year:` |
| Organisations | The organisations | Their names; `organisation:`, `place:`, `concept:` (the organisations of that type), `year:` |
| Polities & rulers | The polities, with their dynasties and rulers | Their names and the names of their rulers; `polity:`, `place:`, `person:` (the polities that the person ruled), `concept:` (the type of the polity or of its dynasty), `year:` |
| Conversions | The conversions of money, weights and measures | Their names; `place:`, `concept:` (the unit or the commodity), `year:` |
| Concepts | The concepts of the thesaurus | Their labels; `concept:`, `profession:`, `status:`, `identity:`, `doctype:`, `scheme:` and `collection:` (the concepts in that scheme or collection) |

- **A search opens on Documents.** Click a tab to see its results; the query stays. The open tab
  is in the url (`/search?q=batavia&tab=ships`), so the back button returns to the tab before, and
  a link opens the same tab. A new query keeps the tab you are on.
- **Without a query a tab lists all its records.** The tiles of the catalogue (`/catalog`,
  "Browse by type") open these lists: *Ships* is `/search?tab=ships`, all 23,395 ships, which
  the filters narrow down. *Documents* opens `/search`, *Thesaurus* the Concepts tab.
- **Plain words are searched in the names of the records.** `batavia` finds the documents with
  that word, and the ships, places and persons called Batavia. `title:batavia` does the same on
  the tabs with records.
- **A pill is searched where it applies.** `person:"Hendrick Swaardecroon"` finds the documents
  that mention that person, and the Persons tab shows the record (1). `profession:"Military occupations"`
  finds documents, the persons with a military occupation, and the military occupations among the
  concepts. `concept:binna` finds no documents, and the concept on the Concepts tab; its card has
  the definition.
- **A place, a person, an organisation or a concept is also searched in the records that name
  it.** `place:Batavia` finds the documents that mention Batavia, the places called Batavia, and
  the persons, ships, organisations and conversions that have Batavia among their places.
  `organisation:"Dutch East India Company"` finds the ships that it owned; `concept:fluyt` the
  ships of that type.
- **On the tabs with records a place is also the places within it, and a concept the concepts
  below it.** The reference data knows that the island Onrust (*Pulau Onrust*) is in Jakarta:
  `place:Batavia` finds the ships of Onrust too, and `concept:watercraft` the ships of every
  type. In the documents a place is the place itself, as it is tagged in the text. On the Places
  tab a place that you picked (from the suggestions, or with the + of the Place filter) is that
  place, first in the list, and the places within it: *Maluku* is Maluku and its 140 places. A
  name that you typed, `place:maluku`, is searched in the names of the places, as before.
- **A region is found by its filter, not by its name yet.** The regions that the hierarchy of
  places adds (*Central Java*, *Maluku*, *Western Cape*) have no names to search in the index
  of 6 December, so `place:"Central Java"` finds nothing and the bar does not suggest them.
  Tick the region in the Place filter, or press its + there: the pill it writes does find it.
- **A dash instead of a number** means that the tab can't search this query: `doctype:letter` says
  nothing about ships, so the Ships tab shows "Ships (–)". Hold the pointer on the tab, or open it,
  to read why. Every part of a query has to apply to a tab: `ship:batavia doctype:letter` shows the
  dash on Ships as well. Words near each other, `( … )~N`, and `NOT IN` are about the text of
  documents, so every other tab shows the dash for them. The Documents tab shows it for the
  three fields that are about records alone: `country:Indonesia` is a search of places, so
  "Documents (–)", and the line under the bar, which reads how the documents are searched, is
  empty.
- **0** means that the tab searched the query and found nothing.
- **A question mark** means that the count could not be made; the other tabs still show theirs.
- **Click the title of a record** to open its object card. A document opens in the viewer, by
  its title or its snippets.
- With the keyboard: Tab to the row of tabs, the arrow keys to move through them, Enter to open
  one. The tabs are in one row on a wide screen, in as many rows as they need on a narrower one, and
  two where the results have little room: on a phone, and on a small laptop screen next to the
  filters.

Example queries (7 December 2026):

| Query | Documents | Other tabs |
| --- | --- | --- |
| `batavia` | 188,154 | Persons 300, Places 25, Ships 92, Organisations 17, Concepts 10 |
| `person:"Hendrick Swaardecroon"` | 131 | Persons 1, Polities & rulers 1, Ships 0; the others a dash |
| `place:Batavia` | 184,373 | Persons 359, Places 25, Ships 12,830, Organisations 22, Conversions 71; Concepts a dash |
| `polity:Siam` | 11,170 | Persons 45, Places 7, Polities & rulers 2; the others a dash |
| `organisation:"Dutch East India Company"` | 17 | Ships 198, Organisations 2; the others a dash |
| `concept:fluyt` | 0 | Ships 368, Concepts 1 |
| `concept:watercraft` | 0 | Ships 9,502 (every ship with a type), Concepts 143 |
| `profession:"Military occupations"` | 208,875 | Persons 357,461, Concepts 308 |
| `concept:binna` | 0 | Concepts 1 |
| `polity:"Arung Palakka"` | 0 | Polities & rulers 1 (Bone, by the name of a ruler) |
| `doctype:letter` | 181,542 | Concepts 3 (*letter* and the two concepts below it); the others a dash |
| `jan year:1700-1710` | 9,961 | Persons 13,532, Ships 3, Polities & rulers 1; Places and Concepts a dash |

## The result list

Every tab lists its results in the same way: on the left a badge with the type, as in the lists
of the catalog, and the date under it, both from the left side; then the name as the title, and
one more line. Click the title to open the object card of a
record, or the viewer for a document. A period is shown as its first and last date, under each
other.

**The way back leads to the result.** Go back with the back button of the browser, and the
results open where you left them, on every tab: the result that you opened is in the middle of
the page, with an orange bar before its title. For a document that you opened by a snippet, it
is the snippet (see "Snippets"). This is for the search that you opened the result from, in the
same tab of the browser, and once: after another tab, filter or page the list is where you put
it. A new search opens at its top.

| Tab | Date | Title | Line under the title |
| --- | --- | --- | --- |
| Documents | The date of the document: "1734", "11 Feb 1694", or its first and last date | Its title | The number of scans and where it was sent from (point at that place, or click it, for its card, with the link to its full card). Below it: where it is in the archive, on one line (the archive and the volume, with "…" for the levels between them; point at the line to see all of it, or click it), and the snippets |
| Persons | "active", and the years in which the sources say something of the person: 1684 to 1725. Mostly the years of an occupation or status, so when the person appears in the archive; a birth or death that is on record counts too. Not how long the person lived | The first name on record | Occupations, then statuses |
| Places | – | Its name | The type of place, and the place it is part of: the one above it in the hierarchy of the places |
| Ships | "active", and the first and the last year that its record and its voyages give (see below) | Its name | The type of ship |
| Organisations | "active", and the years in which the sources say what kind of organisation it was, or what it was for | Its name | The type of organisation |
| Polities & rulers | Years | Its name | The type of polity |
| Conversions | Years | Its name | – |
| Concepts | – | Its label | Its other labels, in every language: eight of them, then "+7" |

- **The years of a ship** are the first and the last year of everything that its record dates
  (when it was built, bought, hired or captured, the periods of its names, its wreck) and of
  all its voyages: the *Meerhuizen* is "active 1714–1730", built in 1714 and wrecked in 1730.
  They are read from the records of the ships on the page, so they appear a moment after the
  list; until then, and when the records can't be read, a ship shows the years of the index.
  A ship without any date has no years.
- **The order and the Date filter of the Ships tab go by the dates of the index.** "Oldest
  first", "Newest first", the Date filter and `year:` use those. Since 6 December the index has
  the dates of the voyages too, and a date for 22,545 of the 23,395 ships (before: 1,425). For
  about one ship in twenty it still lacks the last years that the record has: the *Naaldwijk*
  is 1680–1681 in the index and 1680–1688 by its record. Such a ship can be a little out of
  order, or missing from a period at its end. The years in the list are right.
- **Empty stays empty.** A record without dates or types shows none; places and concepts have no
  dates at all. In the reference data 6% of the polities have a type.
- **Three values at most** on the line, then "+2" for how many more there are. The object card
  has them all.
- **A document shows its first three snippets**, in the order of its text, each with the scan it
  is on ("Scan 939"). They come a moment after the list. When a document has more, the line under
  them says how many, and how many hits they have together ("3 of 21 snippets · 24 hits"): a hit
  is a marked word, a snippet can have more than one, and the viewer steps through the hits.
  "Show all" lists every snippet of the document in place; "Show fewer" goes back to three.
  (A document with more than 500 snippets still to show gets them in parts: "Show 500 more".)
  Click a snippet to open the document in the viewer at that place. See "Snippets" below.
- **The settlement of a document** ("Batavia", after the number of scans) is underlined and has
  the icon of a place, as a place in the sidebar of the viewer. Hold the pointer on it, or click
  or tap it, for the small card of that place, with the link to its full card. A document that
  was sent from more than one settlement shows each of them, with its own card.
- **A row is no wider than reads easily**, also on a wide screen.
- **Where a document is in the archive** is one line: the archive and the volume, with "…" for
  the levels between them. Point at the line to see all of it, or click or tap it. On a phone
  only the volume is shown until then.
- **The years of a record** are the earliest and latest year known of it, not a life span: for a
  person, the first and last year of what the archives say about that person.

**Pages.** A page has ten results. At the end of the row of the tabs it says which ("11–20 of 92
ships"); on a screen that is too narrow for that, on a row of its own under the tabs. Below the list
you page through the results as through the scans in the viewer: ⏮ to the first page, ‹ to the
one before, "Page 4 of 2298", › to the next and ⏭ to the last. Type a number in place of the 4
and press Enter to go to that page. Next to it is the choice of 10, 25 or 50 results on a page. A new query, another tab or another
order starts at the first page; the number of results on a page stays as you set it. A search can be
paged through up to its 10,000th result; with more results the list says so, and narrowing the
search (a filter, another word, a year) shows the others.

**Order.** Next to that, at the end of the row of the tabs, three small buttons: **Relevance**
(the best match first), **Date** and, for the documents, **Inv. no.** Press **Date** for the
oldest first (its arrow points up); press it again for the newest first (the arrow points down). The oldest are sorted by their earliest date, the newest by their latest: the years that
the row shows. Results without a date come last. The order stays when you change the query or a
filter. Places and concepts have no dates, so no order to pick. The documents can also be put in
the order of the archive, with **Inv. no.** (inventory number): by inventory number, and within a volume by
scan. It has an arrow too: press it again for the last volume of the archive first, and within a
volume the last document first. A volume with a letter comes right after its number: 1170,
1171A, 1171B, 1172 (54 of the 6,906 volumes have a letter, as 1457A or 9524II; turned round
that is 1172, 1171B, 1171A, 1170). Sorting by name is not possible yet: the index does not hold
the names in a way that can be sorted.

Examples:

| To see | Open |
| --- | --- |
| The oldest documents that mention a horse | `/search?q=paard&sort=oldest` |
| The documents that mention a horse, in the order of the archive | `/search?q=paard&sort=inventory` |
| The same, from the last volume of the archive back | `/search?q=paard&sort=inventory-desc` |
| The ships called Batavia with known years first | `/search?q=batavia&tab=ships&sort=oldest` |
| Fifty persons on a page | `/search?q=batavia&tab=persons&size=50` |
| The third page of the persons | `/search?q=batavia&tab=persons&page=3` |

## Snippets

A snippet is a piece of the text of a document that shows why the document matched.

- **The matching words are marked in orange**, the colour that the viewer gives the hit it
  opens on (its other hits are yellow), for
  every kind of search: the words you typed and their spelling variants (`paard` also marks
  *paert*), what a wildcard or a `~` finds (`slav*` marks *slaven*, `timmerman~1` marks
  *timmerma*), the mentions that a pill finds (`place:Batavia`, `ship:*`, `event:Payment`), and
  both sides of a search for words near each other (`(place:Batavia event:Payment)~5` marks
  *Batavia* and the word of the payment).
- **A snippet is about 200 characters of the text (two lines on a wide screen), with the
  marked word in the middle**: as much
  text before it as after it, so that you can read what it is about. At the start or the end of
  a document the text is on the other side. Marked words that are close together are in one
  snippet, in the middle of it as a group; a marked word further on has a snippet of its own.
  No text is in two snippets.
- **Every snippet says on which scan it is** ("Scan 939"): the scan of its first marked word.
- **A passage is shown once.** The search index has the last part of many documents twice. A
  snippet from such a copy is the same passage as the one before it, so it is left out and not
  counted.
- **Click a snippet** to open the viewer on that scan, with the marked word highlighted in the
  text and the other hits of your search in the document marked too. The bar at the bottom of the
  viewer ("Search hits 1 of 57") steps through them.
- **The way back leads to the snippet.** Go back from the viewer with the back button of the
  browser, and the results open where you left them: the snippet that you opened is in the
  middle of the page, white with an orange bar before it, and a document that listed all its
  snippets lists them again. A document that you opened by its title has the bar before its
  title, as a result of any tab has (see "The result list").

Try `(place:Batavia event:Payment)~5`, `slav*` or `person:"Hendrick Swaardecroon"`, and click the
first snippet.

**Translations.** Every document has an English translation, made by a language model and not
checked: `translation:( … )` searches it, and the rest of the query searches the original. A
document that matches in its translation shows those snippets first, and then every snippet says
which text it is from: "English translation · scan 12" or "Original · scan 3". A snippet of the
translation opens the viewer on its scan with the English translation next to it; the viewer
does not mark the hit there. Any scan can be opened that way: add `?view=translation` to its
address. Try `translation:((pepper cloves)~5) place:Batavia`, or `translation:(pepper) nagelen`
for snippets of both texts.

Good to know about the translations:

- The words are searched as they are written in the translation: without spelling variants, and
  without the endings of English, so `translation:(pepper)` does not find *peppers*. Write
  `translation:(pepper*)` for both.
- What is between the brackets can be words, phrases, `OR`, `NOT`, wildcards and `( … )~N`. Not
  fields or `NOT IN`: the translation is not annotated.
- `translation:*` only says which documents are meant, those with a translation: it adds no
  snippets. `translation:* place:Batavia` shows the snippets of Batavia in the original.
- Of a translation of more than a million characters, only that first million is marked: a hit
  after it finds the document, but is not among its snippets.

Good to know:

- **A few documents open on the wrong scan, or with other words highlighted.** For the documents
  of inventory numbers 1584 to 2041 (roughly the years 1697 to 1726) the data that says where a
  text is on its scans counts every scan from the start. The search places the scans after each
  other, which is right for about 19 in 20 of these documents. The others wait for new data.
- When the viewer can't find the hit, it opens the document with the message "Search result
  could not be located". That also happens when you open a link to the viewer with a query that
  has an error.
- A snippet whose text is in its document more than once opens the first place that has it.

## Filters

Under the tabs, next to the results, are the filters of the open tab, in a panel as the sidebar
of the viewer. They narrow down that tab; the query in the search bar says what you are looking
for on all tabs. The panel says so: its heading names the tab ("Filter persons"), and under its
search field two lines say what the two controls of a value do: the box filters these results,
the **+** adds the value to the search bar, for every tab (see "Add to search").

| Tab | Filters |
| --- | --- |
| Documents | Date, Archive, Document type, Settlement, Language, Map |
| Persons | Date, Place, Map, Occupation, Status, Identity, Relation, Polity |
| Places | Place type, Place, Country, Map |
| Ships | Date, Place, Map, Ship type, Owner, Voyage departure place, Voyage arrival place |
| Organisations | Date, Place, Map, Organisation type |
| Polities & rulers | Date, Place, Map, Polity type, Dynasty type, Dynasty, Ruler |
| Conversions | Date, Place, Map, Unit, Commodity |
| Concepts | Concept scheme, Broader concept, Collection |

- **Tick a value** to keep only the results with that value. The number behind a value is how
  many results it has, for the query and the other filters.
- **Two values of one filter are alternatives**: place *Semarang* and *Sumbawa* finds the ships
  with either. **Two filters narrow each other down**: place *Makassar* and an owner finds the
  ships of that owner with Makassar among their places.
- **Most filters are trees.** Archive and Document type, and every filter whose values are
  places or concepts of the thesaurus: place, the voyage places of a ship, what a place is part
  of, occupation, status, identity, relation, the types of places, ships, organisations and
  polities, unit, commodity, and the concepts themselves. Open a level with its arrow to see
  what is below it: *Central Java* has *Semarang*, *watercraft* has *sailing vessels*. The
  number of a level is the results with that place or concept or anything below it, and ticking
  a level filters on all of them. What is in two places of a tree is ticked in both when you
  tick one: *steward's mate* is below *steward* and below *mate*. While you search the filters,
  a tree is open down to what was found.
- **A list or a tree scrolls in its own frame.** A filter with many values is as high as about
  eight of them; scroll in it for the others, down to the last. The values with the most
  results come first, and what you ticked is always at the top. A list holds a thousand values;
  a filter with more says so under its list ("The 1,000 of 6,312 with the most results"): find
  the others with the search field above the filters, which also finds what is below the first
  level of a tree. The other filters are lists: owners, rulers, dynasties, the polity of a person,
  countries, concept schemes, collections.
- **Places are in a hierarchy where the reference data has one.** About 1,700 places are in a
  region, an island or a kingdom, and some in more than one. Most birthplaces of persons are
  places outside the gazetteer: they are at the first level, by themselves.
- **"not further specified"** is the first row below a level that is a value too, in slanted
  grey letters. *steward* has the persons who are a steward's mate, and the persons whose record
  says just "steward": those are *not further specified*. Tick it to get them without the levels
  below; its chip above the results reads "steward, not further specified". When every row below
  a level is ticked, the level is ticked, and the other way round. A level with only some rows
  ticked shows a dash.
- **On the Concepts tab** the thesaurus itself is two filters. *Concept scheme* lists the
  schemes, each with the concepts that are in it. *Broader concept* is the tree of the thesaurus:
  the concepts that have concepts below them, from the top concepts down. A concept can be in
  more than one scheme, and below a top concept of another scheme than its own; tick a scheme to
  see the tree of its concepts.
- **Place, on the Places tab**, has the places that a place has to do with in the reference
  data. Mostly those are the places it lies in: tick *Maluku* for the places of Maluku. An
  island is also listed under its villages, and a town under its forts. The line "part of …" of
  a result has only the place it lies in.
- **The globe** (Map) is the last of the filters of every tab whose records have places. It has a
  dot for every place of the results. Drag to turn it,
  scroll to zoom; the pointer on a dot shows the small card of the place, as a place in a text
  of the viewer has it: its name, and its other names once its record is read. Move the pointer
  onto the card and click its title or its arrow for the full card of the place. **A click on a
  dot filters on that
  place**: on the Places tab the list shows that place, on the other tabs the persons, ships or
  other records with that place or a place within it, as a tick in the Place filter does. The
  filter is among the chips; remove it there.
- **A small tree is open**: one with at most fifteen items, as after a narrow search. A large
  tree is closed until you open it.
- **Hold the pointer on a value to see its card**, next to the filters: what the data says about
  that concept, place, person or organisation. For a concept that is its definition, its other
  labels, its scheme and the concept above it; for a place its other names. The title of the
  card opens the full object card. Names without a record (a polity of a person, a country, a
  birthplace outside the gazetteer) and the parts of the archive have no card. The card is for
  the pointer; with the keyboard or on a touch screen, open the object card from a result.
- **Date** is a period of years from 1600 to 1824, set with the slider or the two fields. The
  bars show the number of results per 25 years; hold the pointer on a bar for its years and its
  number. **Click or tap a bar to select its years** (1725–1749). A period without results has
  no bar. The
  filter keeps what has dates that overlap the period. All years is no filter: what has no date
  stays in the results. A period carries over to every tab that has dates; places and concepts
  have none. A link can have years outside 1600–1824: the filter and its chip then have those
  years, and the slider shows the part of them that it has. `year:1700-1710` in the query does the same, and also takes years outside 1600–1824.
- **The search field above the filters** ("Search the filters") searches the values of all
  filters of the tab at once: type `texel` on the Ships tab, and Place and the two voyage places
  show Texel, while the others say that they have no value with it. Every word you type has to
  be in the label; capitals and accents don't matter. A value is also found by its other names:
  `batavia` finds the place *Jakarta*, which then shows "Batavia" behind its label, and `soldaat`
  finds the occupation *soldier*.
- **The chips above the results** are the selected filters of the open tab, in a row under the
  tabs. Without a filter the row is not there. Remove one with its ×,
  or all with "Clear … filters"; the query stays. Every tab remembers its own filters: go to
  another tab and back, and they are still there.
- **The panel of the filters stays on the screen** while the results scroll, under the search
  bar. Its heading and its search field stay at its top, and the filters scroll under them. The
  panel ends at the end of the screen, so its last filter is always within reach; at the end of
  the filters the page itself scrolls on.
- On a small screen the filters open with the button in front of their search field, under the
  tabs.

### Add to search

Every value of every filter has a **+** behind its number. Hold the pointer on it: a tooltip shows the term that
a click adds, in the colour that the search bar will show it in ("Adds Utrecht to the search bar, as place:", or
"Adds year:1700-1710 to the search bar"), the + turns white, and the search bar lights up,
because that is where the term goes. It
writes the value in the search bar as a pill, empties that filter, and searches again: you get as many results as the number behind the value says (a `concept:` pill can find more, see below). Use it to combine a value with the rest of the query
language (`OR`, `NOT`, `( … )~5`), or to keep it when you go to another tab: a filter is only for
its own tab, a pill is searched on every tab.

| From the filter | The search bar gets |
| --- | --- |
| Date, once a period is selected ("+ Add 1680–1690 to the search") | `year:1680-1690` |
| Archive | A pill for that part of the archive |
| Document type | A `doctype:` pill |
| Settlement | `settlement:Ternate` |
| Language | `language:French` |
| Occupation, Status, Identity | A `profession:`, `status:` or `identity:` pill |
| Relation; the types of places, ships, organisations and polities; Unit and Commodity; Broader concept | A `concept:` pill |
| Place, Voyage departure place, Voyage arrival place | A `place:` pill |
| Country (Places tab) | `country:Indonesia` |
| Concept scheme, Collection (Concepts tab) | A `scheme:` or a `collection:` pill |
| Owner | A `person:` or an `organisation:` pill |
| Ruler | A `person:` pill |
| Polity (of a person), Dynasty | `polity:"…"` |

- The pill is the thing itself, so it can find more than the filter did: *Voyage departure
  place: Texel* becomes `place:Texel`, the ships with Texel as any of their places. The pill of a
  level of a tree finds what the level does: the concept and everything below it. A `concept:`
  pill looks in every field of concepts of a tab, so from Unit or Commodity it also finds the
  conversions with that concept as the other of the two, and from Relation the persons with it as
  an occupation, status or identity: for a broad level that can be many more (*commodities*: 699
  conversions as a commodity, 1,210 with the pill).
- "not further specified" is the one row without a +: a pill of a concept is always the concept
  with everything below it, and the + of the level above the row adds that. The globe has none
  either: click a dot to filter on its place.
- **Place on the Places tab** adds a `place:` pill, which is there the place with the places
  within it: as many as the row says.
- **A place outside the gazetteer** (*Stockholm*, the birthplace of 7,244 persons) has a pill
  too. It has no record, so its pill holds its address at GeoNames, which is how the records
  name it: the persons, ships and other records with that place are found. In the documents it
  is searched by its name inside a tagged place, as a typed `place:Stockholm` is; the pill has
  no card of a record.
- **Country, Concept scheme and Collection** write a field that only their own tab searches
  (`country:`, `scheme:`, `collection:`). The other tabs, the documents too, then show a dash:
  a country is known of places, not of documents or persons.
- The back button returns to the search before the +.
- The + adds to the query as it was last searched. Text that you typed in the bar after that and
  did not search is replaced; undo brings it back.

Good to know:

- A place, owner or ruler is shown by its name. A birthplace outside the gazetteer, such as
  Stockholm, has its name from GeoNames.
- Document type is the tree of the thesaurus, with the English label of each type. 45,580 documents
  have no type.
- Settlement is the settlement that a document was sent from: a list of the 35 settlements, for
  226,263 documents. 733 documents were sent from more than one settlement: such a document is
  counted with each of them, and found by each (`settlement:Jambi` also finds the documents of
  Batavia and Jambi together). It is a list and not a tree of places: in the hierarchy of the
  places no two settlements are below the same place.
- On the Documents tab the Map shows the settlements: a circle per settlement, as large as its
  number of documents for the search. A click on a circle is the Settlement filter. Only the
  side of the globe that you see takes the pointer: turn the globe to reach the other places.
- Language lists the languages of the documents by their English names. A document can have more
  than one, so the numbers add up to more than the number of documents.

Example filters (7 December 2026):

| Url | Finds |
| --- | --- |
| `/search?tab=ships` with Place *Makassar* ticked | 6,297 ships |
| `/search?tab=persons` with Occupation *rank* ticked | 329,744 persons: every rank below it |
| `/search?tab=persons`, *steward* searched in the filters, with *not further specified* below it ticked | 2,877 persons recorded as a steward; *steward* with what is below it has 5,555 |
| `/search?tab=ships` with Place *Central Java* opened and *Semarang* ticked | 2,097 ships; *Central Java* itself has 3,398 |
| `/search?tab=places` with Country *Japan* ticked | 374 places |
| `/search?date=1700:1710` | 23,883 documents, 56,986 persons, 2,413 ships, 117 organisations, 157 polities, 24 conversions |
| `/search?tab=concepts` with Concept scheme *Occupations* ticked | 2,402 concepts |

## Query expansion

A plain word is also searched in its spelling variants: *paard* also finds *paerd*,
*peerd* and *paart*. The line under the search bar says so, at its end: "Also searching variants of **paard** +29",
with for each word the number of variants that are searched.

- **Show variants** opens a list of every word with its variants, per method, under that line,
  on the right. Untick a variant, a
  method or a whole word to search without it; the number in the line follows, and so do the
  results and the numbers of the facets. A variant that two methods give goes off under both.
- **Expand words**, the checkbox in front of the line, switches all of it off and on: off, "only
  the words as typed are searched". What you had unticked is kept for when you switch it on again.
- When a word has no variants, the line says "No variants found for these words."
- A query with more than fifty plain words, such as a pasted sentence: the first fifty are
  searched with their variants, the others as typed.

- **A phrase in quotes is searched as written**, without variants: `"wilde paarden"` finds
  those two words and no others. Put one word in quotes, `"paard"`, to search that word without
  its variants while the other words of your query keep theirs.
- Variants are searched for plain words, also inside `( … )~N` and after `NOT`. Not
  for the value of a pill (`person:coen`), a word with a wildcard or a `~`, a number, or either
  side of `NOT IN`.
- The variants come from the kweepeer service (`https://kweepeer.globalise.nl`): a historical
  lexicon, and words that are used like the word in these archives. A variant that is not much like
  the word is left out. When the service does not answer within five seconds, the words are
  searched as written, and the line says so: "The expansion service could not be reached; the
  words are searched as typed." The next search asks again.
- The viewer highlights every variant, also the ones that were unticked on the search page. When
  the service does not answer the viewer, it highlights the words as written only.

## The url

A search can be shared or bookmarked: the url holds everything. Every new query is a step in the
history of the browser, and so is opening a tab, so the back button returns to the query or the
tab before; changing a filter, the page or the order is not a step. The + of a filter value
changes the query, so it is a step.

| Parameter | Meaning | Example |
| --- | --- | --- |
| `q` | The query | `/search?q=paard` |
| `ead` | Archive, one per selected value | `/search?q=paard&ead=05a67eb9-c02d-58de-9bd7-e39fea577b4c` |
| `document_type` | Document type | |
| `settlement` | Settlement, by its name; also set by a click on the map | `/search?q=slav*&settlement=Ternate` |
| `language` | Language, by its code | `/search?q=slav*&language=fra` |
| `date` | Years, as `from:to`, the earlier year first. For every tab that has dates. Anything else is no filter | `/search?q=paard&date=1650:1700` |
| `tab` | The open tab: `persons`, `places`, `ships`, `organisations`, `polities`, `conversions` or `concepts`. Without it: the documents | `/search?q=batavia&tab=ships` |
| `<tab>.<filter>` | A filter of a tab other than the documents, one per selected value: `persons.occupation`, `ships.type`, `ships.owner`, `polities.dynasty_type`, `concepts.scheme`, … The value is what the index holds, mostly the address of a record | `/search?tab=concepts&concepts.scheme=https://id.globalise.nl/hdl:20.500.14722/thesaurus:225cef07-5b8e-4a8b-a141-2471a0cffce8` |
| `page` | The page of the results, from the second on | `/search?q=batavia&page=3` |
| `size` | The number of results on a page: `25` or `50`. Without it: 10 | `/search?q=batavia&size=25` |
| `sort` | The order: `oldest`, `newest`, or for the documents `inventory`. Without it: by relevance | `/search?q=batavia&sort=oldest` |

`/search#archive-search` opens the page with the cursor in the search bar.

## On a phone

On a narrow screen (tested at 390 pixels wide) the page is one column, and nothing scrolls
sideways.

- **The search bar** has the **+** of the menu in front and one button behind it, the magnifying
  glass: it opens a menu with Search, Undo, Redo and Clear. The Go or Enter key of the keyboard
  searches too. Suggestions and the + menu open under the bar, over the width of the screen.
- **The search bar and the row of the filters go away while you scroll down**, and come back
  when you scroll up a little, or type. On a phone on its side the filters are next to the
  results, as on a large screen, and get the room of the bar while it is away.
- **The variants** ("Expand words") are under the search bar and scroll away with the page: the
  bar that stays is the bar itself and the line that reads your query. Which results are shown
  and their order are above the list.
- **The filters are behind the button under the tabs** (a panel with an arrow), in front of the
  search field of the filters. That row stays under the search bar while you scroll. The button
  opens the filters as a panel over the page, from the left; a tap on the search field opens the
  panel too, with the field ready to type in. The open panel has the same row at its top, and
  its button closes the panel; a tap next to the panel closes it too. Tick a value and the
  results behind the panel follow. The filters you ticked are chips above the results; the × of a chip
  takes a filter away without opening the panel. The same chips are in a bar at the bottom of
  the panel, with "Clear … filters": they stay there while the filters scroll, so you see what
  is filtered on while you tick.
- **The filters scroll as one list**, and a filter with many values scrolls in its own frame,
  as on a large screen.
- **The date**: drag an end of the slider, type the years in the two fields, or tap a bar to
  select its years.
- **The tabs** are on two rows that are both full: the open one with its name and its number,
  twice as wide as the others, which have the icon of their type and a rounded number. The
  numbers have no brackets here. On the narrowest phones a long name is cut short ("Perso…").
  The line under the tabs names what the open tab shows ("1–10 of 92 ships").
- **A result** shows of its place in the archive only the volume; tap that line for all of it.
- **The globe** of the filters turns with one finger and zooms with two (pinch).
- **Tap a pill** for its card, and a snippet to open the document in the viewer.
- The cards of the values of a filter need a pointer; on a phone, open the object card from a
  result.

## Keyboard and screen reader

Everything on the page can be reached and used with the keyboard. Tab goes from part to part;
inside a part the arrow keys move.

| Part | Keys | For a screen reader |
| --- | --- | --- |
| The page | | One main part with the heading "Search the archives"; the filters are a part named after the tab ("Filter persons") |
| The search bar | See the keys under "The search bar" | The text box "Search the archives", described by the sentence under it; the messages about the query are read out when they appear |
| The + menu | See the keys under "The + menu" | A toolbar; the line under the items is the description of the item that has the focus |
| Suggestions | ↓ ↑, Enter or Tab, → ←, Escape | A list of options in groups; a line of a tree says its level |
| Tabs | ← →, Enter | A list of tabs, each named with its name and its count, also where the screen shows only an icon; a tab that can't search the query is described by the reason |
| Results | Tab, Enter. Back from the viewer or an object card, the focus is on the snippet or the title that you opened | A list; each title is a heading and a link. How many results a search has ("1–10 of 92 ships"), that it has none, and why a tab is not searched are read out when they appear. The snippet or title that you come back to is the current one of the list |
| Filters | Tab to the heading of a filter (Enter or Space opens and closes it) and on to its values. ↓ ↑ go through the values, and Space ticks the one that has the focus. → opens a level, and → again goes to the checkbox of the value and on to its +; ← goes back, and closes the level | Each filter is a button that opens a group of checkboxes; a row says whether it is ticked. A bar of the date histogram is named by its years and its number of results, the two ends of the slider are "From year" and "To year", and the × of a chip says which filter it removes |
| Pages and order | Tab, ← →, Enter; in the number of the page: type a number and Enter. On another page the focus is at the top of the list | "Pages of results" with "First page", "Previous page", "Current page number, 1 to 9", "Next page" and "Last page"; "Order of the results", "Results per page" |
| The date | Tab to a bar, Enter or Space | Each bar is a button named by its years and its number of results; pressing it selects its years |

- A message that needs your attention (an error in the query, a request that failed) is read out
  when it appears. Its "Try again" button is right behind it.
- Lighthouse gives `/search?q=batavia` an accessibility score of 100, on a desktop and on a
  phone; a test asks for 90 or more.
- The line that says where a document is in the archive is a button, named "Place in the
  archive:" and every level, also while it shows the archive and the volume only. Speech
  control finds it by what it shows ("NL-HaNA 1.04.02", or the volume).
- In the high contrast of the system (forced colours) the open tab, the chosen order, a ticked
  filter and a pill keep a mark that shows.
- With the page zoomed in to 200% nothing is cut off. At 400% the card of a pill scrolls, and the
  orders above the results go on two lines.
- The search bar has a ring around it while the cursor is in it, as every other control has.
- Not there yet: a screen reader is not told that a pill can be opened (Alt+↓ next to it), the
  cards of the values of a filter need a pointer, the nine bars of the date histogram are nine
  stops for Tab, and after "Try again" the focus has to be brought back with Tab. Escape clears
  the bar when no list of suggestions is open, also when the list is still on its way; undo
  brings the query back.

## When something goes wrong

The page always says what happened, and the rest of the page stays usable. No request takes
longer than ten seconds without a message.

| What you see | What it means | What to do |
| --- | --- | --- |
| "No documents found." (or persons, ships, …) | The search ran and found nothing | Use fewer words, a wildcard, or look at the counts of the other tabs |
| A dash as the count of a tab | That tab can't search this query: a part of it is not about its records | Hold the pointer on the tab, or open it, to read why |
| A red line under a part of the query, and a message under the bar | An error in the query. It is not searched; the results of the search before stay | Correct it: see "Mistakes in a query" |
| An orange line, and a message marked "Note" | The query is searched, in the way the note says | Nothing, unless you meant something else |
| "This query has an error, so it is not searched. Correct it in the search bar and press Enter." | The address of the page has a query with an error | Correct it in the bar |
| "This wildcard is too broad to search quickly; add more letters." or "This search takes too long. Make it more specific, for example with a year or an extra word." | The search server worked on the search for eight seconds and stopped | Change the search as the message says. "Try again" searches the same again |
| "This search is too large for the search server. Pick a narrower concept, or search with fewer words or spelling variants." | The search holds more than the search server takes in one request at the moment. One search is known to: the top group of the occupations, *occupations by activity group*, on the Documents tab, where each of the 600 occupations below it is searched in the text. Very many words with all their spelling variants could too | Pick a group or a concept below it, or use fewer words. The tabs with records search such a group as one value: they show their results, and the Documents tab has "?" as its count |
| "No answer within ten seconds." | The page asked, asked again, and after ten seconds stopped waiting: the network or the server is slow or down | "Try again", right behind the message |
| "This search could not be run. Check the query, or try again." | The server answered with an error, or the request did not reach it three times in a row: also when your own connection is gone | "Try again", once the connection is back; when it keeps failing, try a simpler query |
| "This filter could not be loaded.", "The number of results per tab could not be loaded.", "The snippets of this document could not be loaded." | That part of the page failed; the other parts are there | "Try again" in that part |
| A question mark as the count of a tab | The count of that tab failed; the other tabs have theirs | Open the tab: its list is searched anew |
| "label not loaded" in a chip of a filter | The name of the selected value could not be read; the filter itself works | Reload the page |
| "The expansion service could not be reached; the words are searched as typed." | The service for spelling variants did not answer within five seconds | Nothing: the next search asks again |
| "There is no page 40 of these results." | The address has a page beyond the last one | "Go to the first page" |
| "The details could not be loaded." in a card | The record of a pill or of a filter value could not be read | The search works without it |
| "Search result could not be located" in the viewer | The viewer could not find the hit of the snippet in the document; it shows the first hit, or the first page | Step through the hits with the bar at the bottom |

A request that does not reach the server is first sent again by the page itself, twice, a second
apart: a network that drops for a moment is not seen. An error that the server answers with is
shown at once.

## What is kept of your searches

The portal keeps the searches that are run, to learn what people look for and what the search
does not find yet: the text of the search bar, the tab, the number of results, whether a filter
was on (not which one), and the time to the minute. It keeps nothing that says who searched: no
address, browser, cookie or account, and no other part of the address of the page. Another
page, order, filter or tab of the same search is not kept again. The searches are kept in the
order in which they were run: when few people search, searches right after each other are
likely those of one visit, though nothing says whose. What you type in the search bar is kept
as you typed it, a name too. The searches are deleted after twelve months.

Your own browser remembers which result you opened last, and from which search, to bring you
back to it (see "The result list"). That stays in your browser, and is gone when you close
its tab.

## What the search does not do yet

Collected from the sections above, with what causes it.

| What | Why | See |
| --- | --- | --- |
| Find the documents of the top group of the occupations (*occupations by activity group*) | The search server takes small requests only at the moment, and this search names some 600 occupations. The groups below it are found, and so are the persons of the top group | When something goes wrong |
| Find a region of the place hierarchy by its name (`place:"Central Java"`) | The regions have no names to search in the index yet; their filter and its + do find them | Tabs |
| Find a word of a translation in its other forms (*peppers* for *pepper*) | The index holds the words of the translations as they are written; use a wildcard, `translation:(pepper*)` | Snippets |
| See the hit of a translation snippet marked in the viewer | The translation view of the viewer shows the text without marks | Snippets |
| Search the headers or the margins of a page separately | Not part of the search: `header:` and `margin:` are not fields, and are searched as text with a note | Mistakes in a query |
| Find a tagged person, ship or organisation by its record, as a place is | Only places have the id of their record in the text. A picked person, ship or organisation is found by every spelling of its record | Fields |
| Find a polity as such in the text | Polities are not tagged; `polity:` finds place mentions with a name of the polity | Fields |
| Tell ships from other objects | The text has one kind of annotation for everything that people made | Fields |
| Find events of *Coercion, control, punishment* | The index has the 28 event types of an earlier version of the event ontology; this category has none of them | Fields |
| Operators in small letters | `and`, `or` and `not` are words; the bar says so where one stands between two terms | The query language at a glance |
| Suggest words of the text itself | The suggestions are the names of the reference data; `perzie` does not find *Perzië* | Suggestions |
| Sort by name | The index does not hold the names in a way that can be sorted | The result list |
| Page beyond the 10,000th result | As far as the search server pages; narrow the search down | The result list |
| Order or filter the ships by all their dates | The index has the dates of the voyages since 6 December, but not every last year of a ship (about one ship in twenty); the years in the list are read from the records | The result list |
| Open every snippet on the right scan | For some documents of inventory numbers 1584 to 2041 the data that places a text on its scans is wrong | Snippets |
| Show the card of a filter value without a pointer | The card opens under the pointer | Filters |
