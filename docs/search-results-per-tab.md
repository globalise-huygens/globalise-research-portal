# Search results: what each tab shows

Dec 3, 2026 · @Lodewijk

Every tab shows the same compact row: a date column on the left, the label as the title line, and at most one short second line. Facets are everything the indexes hold, and every facet with a hierarchy shows it as a tree.

## Principles

- **Uniform.** All entity tabs use the row layout of the Documents tab: earliest–latest date on the left, label shown on the right (in the main results pane). Only the second line differs per type.
- **Concise.** No badges, mention counts or snippets: the indexes have none. A row is two lines at most.
- **Empty stays empty.** A missing date or second-line value leaves its space blank, with no placeholder text. Places and concepts have no dates, so their date column stays empty to keep the rows aligned.
- **Labels, not ids.** Values that are ids (places, concepts, owners, rulers) are shown by their label, looked up once per page of results.
- **Click opens the object card**, from the record's `id`, on every tab.

## Result rows

| Tab | Date column (left) | Title line | Second line |
| --- | --- | --- | --- |
| Documents | Start–end date | Title | Unchanged: as the Documents tab shows it now (i.e. number of scans, settlement where doc was sent from; row below: archival path, like in prototype) |
| Persons | `date_begin`–`date_end` | First name from `title` (the `label` is a placeholder for all 728,921) | Occupations · statuses |
| Places | Empty (no dates) | `label` | Place type · part of |
| Ships | `date_begin`–`date_end` | `label` | Ship type |
| Organisations | `date_begin`–`date_end` | `label` | Organisation type |
| Polities | `date_begin`–`date_end` | `label` | Polity type |
| Concepts | Empty (no dates) | `label` | Broader concept (one level up) |
| Conversions | `date_begin`–`date_end` | `label` | None |

Details per second line:

- **Persons.** Occupations first, then statuses. Leave out statuses that are also an occupation of that person: in the live index every occupation is repeated in `person_status`. Show at most three values in total, then "+n".
- **Places.** Type from `place_classification`, part of from `place_hierarchy` (24% filled). Show the nearest parent only.
- **Organisations.** Type from `organization_classification`. It is stored but not yet filterable; showing it needs only the stored value.
- **Polities.** Type from `polity_type` (6% filled), so most rows have no second line.
- **Concepts.** The broader concept is not in the index yet (see Hierarchy). Until it is, leave the second line empty rather than showing something else.
- **Conversions.** Nothing extra; a click opens the object card like on the other tabs.
- **Voyages.** No tab: voyages are folded into ships.

## Facets

Each tab shows every facet its index holds, in this order. A facet that is stored but not yet filterable is added as soon as the index allows it.

| Tab | Facets |
| --- | --- |
| Documents | Date, archive, document type. No occupation or other entity facets |
| Persons | Date, place, occupation, status, identity, relation, polity |
| Places | Place type, part of, country (once filterable). No date. Coordinates: see below |
| Ships | Date, place, ship type, owner, departure, arrival |
| Organisations | Date, place, organisation type (once filterable) |
| Polities | Date, place, polity type, dynasty type, dynasty, ruler |
| Concepts | Concept scheme, collection. No date or place |
| Conversions | Date, place, unit, commodity |

- **Polity type** is one facet: `polity_polity_classification` and `polity_type` hold the same path.
- **Ruler** holds person ids whose label is a placeholder. Show the first name from the person's `title`, the same lookup as the Persons title line.
- **Status** leaves out values that are also occupations only in the result row, not in the facet: the facet shows the index as it is.
- **Coordinates** are not a facet, unless the globe map in the repo can act as one (select an area, filter the places). Check this first; if it works, add it to the Places tab.
- **Not in any index, so no facet:** gender, and birth and death as separate events.

## Hierarchy

Every facet whose values sit in a hierarchy shows them as an expandable tree, with counts per level. Today only the document facets have the hierarchy in the index; the rest show a flat list until it is added.

| Facet | Tabs | Hierarchy in the index (3 Dec) |
| --- | --- | --- |
| Archive | Documents | Yes, as a path |
| Document type | Documents | Yes, as a path |
| Place, part of, departure, arrival | Persons, places, ships, organisations, polities, conversions | Partly: `place_hierarchy` gives "falls within" for 24% of places |
| Occupation, status, identity, relation | Persons | No: the concept itself only. The older `persons` index has the occupation hierarchy, but we shouldn't use that |
| Ship type, organisation type, polity type, dynasty type | Ships, organisations, polities | No: concept ids only |
| Unit, commodity | Conversions | No: concept ids only |
| Concept scheme, collection | Concepts | No: a flat list of 17 schemes and 3 collections, names not in the index |

While a facet has no hierarchy in the index, show it as a flat list of labels.

## Notes for Fable

- [ ] **Check for hierarchy regularly.** At the start of every task, check `reference-data-pipeline/data/paths/*.yaml` on origin/main and the live index mappings for new broader or path fields. When one appears, switch that facet to a tree, and fill the concept second line. Log each check in DECISIONS.md.
- [ ] Add the place country facet and the organisation type facet once they are filterable.
- [ ] Check whether the globe map in the repo can serve as a coordinates facet on the Places tab.
- [ ] Look up concept scheme names, which are not in the index, for the concept scheme facet.
