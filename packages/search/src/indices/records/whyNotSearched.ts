import type { TreeQuery } from '@knaw-huc/searchfield';
import { findField, findSearch, findTabs } from '../../fields/fieldRegistry';
import { tabDefinitions, type RecordsTab } from '../../fields/tabs';

/**
 * Why a tab with records can't search a query: the first part of it that has no meaning for the
 * records of the tab. Such a tab shows "–" and this reason, and not 0 results. Undefined when the
 * tab can search the whole query.
 *
 * Every part of a query has to apply: `ship:batavia doctype:letter` asks for something that is both,
 * and no ship is a letter.
 */
export default function whyNotSearched(query: TreeQuery | undefined, tab: RecordsTab): string | undefined {
  if (!query) {
    return undefined;
  }
  const { results } = tabDefinitions[tab];
  const inTextOnly = (what: string) => `${what} is about the text of documents, so this query is not searched in the ${results}.`;

  switch (query.type) {
    case 'and':
    case 'or':
      return firstReason(query.clauses, tab);
    case 'not':
      return whyNotSearched(query.clause, tab);
    case 'proximity':
    case 'near':
      return inTextOnly('“( … )~N”');
    case 'not-in':
      return inTextOnly('“NOT IN”');
    case 'containing':
    case 'notcontaining':
      return inTextOnly(`“${query.type}( … )”`);
    case 'field':
    case 'year':
      return whyFieldNotSearched(query.field, tab);
    case 'entity':
      // A pill of a type that is no field is searched as its label, in the names
      return query.field && findField(query.field) ? whyFieldNotSearched(query.field, tab) : undefined;
    case 'any':
      // "Any occupation" is a person with an occupation, and no concept
      return findSearch(query.field, tab)?.by === 'conceptRecord'
        ? `“${query.field}:*” is not searched in the ${results}.`
        : whyFieldNotSearched(query.field, tab);
    default:
      return undefined;
  }
}

function firstReason(clauses: TreeQuery[], tab: RecordsTab): string | undefined {
  for (const clause of clauses) {
    const reason = whyNotSearched(clause, tab);
    if (reason) {
      return reason;
    }
  }
  return undefined;
}

function whyFieldNotSearched(field: string, tab: RecordsTab): string | undefined {
  if (findSearch(field, tab)) {
    return undefined;
  }
  const searchedIn = findTabs(field).map((other) => tabDefinitions[other].results);
  return `“${field}:” is about ${toList(searchedIn)}, so this query is not searched in the ${tabDefinitions[tab].results}.`;
}

// "documents", "documents and concepts", "documents, persons and concepts"
function toList(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}
