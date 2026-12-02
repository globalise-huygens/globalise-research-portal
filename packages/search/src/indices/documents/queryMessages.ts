import type { TreeQuery } from '@knaw-huc/searchfield';
import { findAnnotationType, findEventTypes } from '../../fields/annotationTypes';
import { type DocumentsSearch, findField } from '../../fields/fieldRegistry';
import { canSearchAny, toPillValue, type PillValue } from './pills';

export type QueryMessages = {
  // Why the query can't be searched in the documents. With an error the search is not run
  errors: string[];
  // What the user should know about how the query was searched
  notices: string[];
};

export const translationsNotSearchableMessage = 'Translations are not searchable yet.';

/**
 * What the registry knows about a query without asking the server: parts that the documents index
 * can't search (yet), and parts that are searched in another way than they read.
 */
export function getQueryMessages(query: TreeQuery | undefined): QueryMessages {
  const errors = new Set<string>();
  const notices = new Set<string>();

  const visitValue = (field: string, value: PillValue) => {
    const search = findField(field)?.search.documents;
    const text = value.kind === 'record' ? value.label : value.text;
    if (search?.by === 'names') {
      notices.add(search.notice(value.kind === 'text' && value.pattern ? value.pattern : text));
    } else if (search?.by === 'event' && !findEventTypes(text)) {
      errors.add(`“${text}” is not an event type or an event category.`);
    } else if (search?.by === 'annotationType' && !findAnnotationType(text)) {
      errors.add(`“${text}” is not an annotation type.`);
    }
  };

  // The values of a pill, through the brackets of `event:(Payment OR Purchase)`
  const visitValues = (field: string, clause: TreeQuery) => {
    const search = findField(field)?.search.documents;
    if (clause.type === 'and' || clause.type === 'or') {
      clause.clauses.forEach((part) => visitValues(field, part));
    } else if (clause.type === 'not') {
      // These are found as one place in the text, where "not" has no meaning
      if (search && ['annotation', 'names', 'annotationType', 'token'].includes(search.by)) {
        errors.add(`NOT can’t be used inside “${field}:( … )”. Put it outside the brackets, as in ${field}:a NOT ${field}:b.`);
      }
      visitValues(field, clause.clause);
    } else {
      const value = toPillValue(clause);
      if (value) {
        visitValue(field, value);
      } else if (search && takesValuesOnly(search)) {
        errors.add(`“${field}:” takes a word, a phrase or a word with a wildcard, not “${clause.raw ?? clause.type}”.`);
      }
    }
  };

  const visit = (node: TreeQuery) => {
    switch (node.type) {
      case 'and':
      case 'or':
      case 'proximity':
      case 'near':
        node.clauses.forEach(visit);
        break;
      case 'not':
        visit(node.clause);
        break;
      case 'not-in':
      case 'containing':
      case 'notcontaining':
        visit(node.clause);
        visit(node.container);
        break;
      case 'field': {
        const search = findField(node.field)?.search.documents;
        if (search?.by === 'translation' && !search.available) {
          errors.add(translationsNotSearchableMessage);
        } else {
          visitValues(node.field, node.clause);
        }
        break;
      }
      case 'entity':
        if (node.field) {
          visitValue(node.field, toPillValue(node)!);
        }
        break;
      case 'any': {
        const search = findField(node.field)?.search.documents;
        if (search?.by === 'translation' && !search.available) {
          errors.add(translationsNotSearchableMessage);
        } else if (search && !canSearchAny(search)) {
          errors.add(`“${node.field}:*” can’t be searched. Give “${node.field}:” a value, as in ${node.field}:${examples[node.field] ?? 'value'}.`);
        }
        break;
      }
      default:
        break;
    }
  };

  if (query) {
    visit(query);
  }
  return { errors: [...errors], notices: [...notices] };
}

// The fields whose value is looked up or compared as a whole, so a `~` or a regular expression has no meaning
function takesValuesOnly(search: DocumentsSearch): boolean {
  return ['concept', 'event', 'keyword', 'names', 'annotationType', 'token'].includes(search.by);
}

const examples: Record<string, string> = {
  polity: 'Mataram',
  concept: 'koopman',
  type: 'place',
  placeId: 'GLOB2_894',
};
