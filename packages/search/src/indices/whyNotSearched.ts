import type { TreeQuery } from '@knaw-huc/searchfield';
import { canSearch, findField, findSearch, findTabs } from '../fields/fieldRegistry';
import { isRecordsTab, tabDefinitions, type Tab } from '../fields/tabs';

/**
 * Why a tab can't search a query: the first part of it that has no meaning for what the tab
 * holds. Such a tab shows "–" and this reason, and not 0 results. Undefined when the tab can
 * search the whole query.
 *
 * Every part of a query has to apply: `ship:batavia doctype:letter` asks for something that is both,
 * and no ship is a letter. A tab with records can't search what is about the text of documents;
 * the documents can't search a field that is about records alone (`country:`).
 */
export default function whyNotSearched(query: TreeQuery | undefined, tab: Tab): string | undefined {
  if (!query) {
    return undefined;
  }
  const { results } = tabDefinitions[tab];
  const ofRecords = isRecordsTab(tab);
  // What is about the text is searched by the documents: there the parts of it have to apply
  const inTextOnly = (what: string, parts: TreeQuery[]) => (ofRecords
    ? `${what} is about the text of documents, so this query is not searched in the ${results}.`
    : firstReason(parts, tab));

  switch (query.type) {
    case 'and':
    case 'or':
      return firstReason(query.clauses, tab);
    case 'not':
      return whyNotSearched(query.clause, tab);
    case 'proximity':
    case 'near':
      return inTextOnly('“( … )~N”', query.clauses);
    case 'not-in':
      return inTextOnly('“NOT IN”', [query.clause, query.container]);
    case 'containing':
    case 'notcontaining':
      return inTextOnly(`“${query.type}( … )”`, [query.clause, query.container]);
    case 'field':
    case 'year':
      return whyFieldNotSearched(query.field, tab);
    case 'entity':
      // A pill of a type that is no field is searched as its label, in the names
      return query.field && findField(query.field) ? whyFieldNotSearched(query.field, tab) : undefined;
    case 'any':
      // "Any occupation" is a person with an occupation, and no concept
      return ofRecords && findSearch(query.field, tab)?.by === 'conceptRecord'
        ? `“${query.field}:*” is not searched in the ${results}.`
        : whyFieldNotSearched(query.field, tab);
    default:
      return undefined;
  }
}

function firstReason(clauses: TreeQuery[], tab: Tab): string | undefined {
  for (const clause of clauses) {
    const reason = whyNotSearched(clause, tab);
    if (reason) {
      return reason;
    }
  }
  return undefined;
}

function whyFieldNotSearched(field: string, tab: Tab): string | undefined {
  // The documents search what is no field of the registry as they did before there was one
  if (canSearch(field, tab) || (!isRecordsTab(tab) && !findField(field))) {
    return undefined;
  }
  const searchedIn = findTabs(field).map((other) => tabDefinitions[other].results);
  return `“${field}:” is about ${toList(searchedIn)}, so this query is not searched in the ${tabDefinitions[tab].results}.`;
}

// "documents", "documents and concepts", "documents, persons and concepts"
function toList(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}
