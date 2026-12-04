import { isPositional } from './fields';
import type { FieldList } from './fields';
import type { FieldKind, QueryDiagnostic, TreeQuery } from './types';

type Context = {
  // Inside `( … )~N` or near( … )
  proximity: boolean;
  // Inside `translation:( … )`
  translation: boolean;
};

// The rules that depend on where a part of the query is: what can be inside `( … )~N`, inside
// `translation:( … )`, and on either side of NOT IN.
export default function validateQuery(query: TreeQuery, fields: FieldList): QueryDiagnostic[] {
  const diagnostics: QueryDiagnostic[] = [];
  const error = (query: TreeQuery, message: string, to = query.span.to) => {
    diagnostics.push({ from: query.span.from, to, severity: 'error', message });
  };

  // A field, "any …", year or picked suggestion: a pill
  const checkPill = (pill: TreeQuery, field: string | undefined, context: Context) => {
    const kind = field ? fields.kindOf(field) : undefined;
    const name = fieldName(pill);
    if (context.translation) {
      error(pill, `${name} can’t be used inside translation:( … ), because the translation isn’t annotated.`);
    } else if (context.proximity && kind === 'translation') {
      error(pill, 'translation:( … ) is another text, so it can’t be inside ( … )~N. Put the ~N inside it: translation:((pepper cloves)~5).');
    } else if (context.proximity && kind && !isPositional(kind)) {
      error(pill, `${name} is not marked in the text, so it can’t be inside ( … )~N.`, nameEnd(pill));
    }
    return kind;
  };

  const visit = (query: TreeQuery, context: Context) => {
    switch (query.type) {
      case 'and':
      case 'or':
        query.clauses.forEach((clause) => visit(clause, context));
        break;
      case 'not':
        if (context.proximity) {
          error(query, 'NOT can’t be used inside ( … )~N. Put it outside the brackets: (a b)~5 NOT c.');
        }
        visit(query.clause, context);
        break;
      case 'proximity':
      case 'near':
        query.clauses.forEach((clause) => visit(clause, { ...context, proximity: true }));
        break;
      case 'field': {
        const kind = checkPill(query, query.field, context);
        // The value of a field has the same rules: `person:((a NOT b)~5)`
        visit(query.clause, kind === 'translation' ? { proximity: false, translation: true } : context);
        break;
      }
      case 'any':
      case 'year':
      case 'entity':
        checkPill(query, query.field, context);
        break;
      case 'containing':
      case 'notcontaining':
        if (context.translation) {
          error(query, `${query.type}( … ) can’t be used inside translation:( … ), because the translation isn’t annotated.`);
        } else if (hasNot(query.container) || hasNot(query.clause)) {
          error(query, `NOT can’t be used inside ${query.type}( … ). Put it outside the brackets.`);
        }
        break;
      case 'not-in':
        if (context.translation) {
          error(query, 'NOT IN can’t be used inside translation:( … ), because the translation isn’t annotated.');
          break;
        }
        checkNotIn(query.clause, query.container);
        visit(query.clause, context);
        break;
    }
  };

  const checkNotIn = (clause: TreeQuery, container: TreeQuery) => {
    if (!canBeContained(clause)) {
      error(clause, 'Put a word, a phrase or a pill before NOT IN, as in batavia NOT IN place:*.');
    }
    pillsOf(clause).forEach((pill) => {
      const kind = fields.kindOf(pill.field);
      if (kind && !isPositional(kind)) {
        error(pill, `${fieldName(pill)} is not marked in the text, so it can’t be before NOT IN.`, nameEnd(pill));
      }
    });
    const kind = containerKind(container, fields);
    if (kind === null) {
      error(container, 'Put a field after NOT IN, as in batavia NOT IN place:*.');
    } else if (kind && !isPositional(kind)) {
      error(container, `${fieldName(container)} is not marked in the text, so it can’t follow NOT IN.`);
    }
  };

  visit(query, { proximity: false, translation: false });
  return diagnostics;
}

const words = ['term', 'phrase', 'prefix-wildcard', 'wildcard', 'fuzzy', 'regex', 'field', 'any', 'entity'];

// Whether a part of the query has a NOT in it, at any depth
function hasNot(query: TreeQuery): boolean {
  switch (query.type) {
    case 'not':
      return true;
    case 'and':
    case 'or':
    case 'proximity':
    case 'near':
      return query.clauses.some(hasNot);
    case 'field':
      return hasNot(query.clause);
    default:
      return false;
  }
}

function canBeContained(query: TreeQuery): boolean {
  return words.includes(query.type) || (query.type === 'or' && query.clauses.every(canBeContained));
}

// The fields and "any …" pills before NOT IN, also in an OR of them
function pillsOf(query: TreeQuery): (TreeQuery & { type: 'field' | 'any' })[] {
  if (query.type === 'or') {
    return query.clauses.flatMap(pillsOf);
  }
  return query.type === 'field' || query.type === 'any' ? [query] : [];
}

// The kind of the field after NOT IN: undefined when the field list doesn't say, null when it isn't a field
function containerKind(container: TreeQuery, fields: FieldList): FieldKind | undefined | null {
  switch (container.type) {
    case 'field':
    case 'any':
      return fields.kindOf(container.field);
    case 'entity':
      return container.field ? fields.kindOf(container.field) : undefined;
    default:
      return null;
  }
}

// The field of a pill as it was written, `occupation:` rather than `profession:`
function fieldName(pill: TreeQuery): string {
  const raw = pill.raw ?? '';
  const colon = raw.indexOf(':');
  return pill.type === 'entity' || colon < 0 ? `“${pill.raw}”` : `“${raw.slice(0, colon + 1)}”`;
}

function nameEnd(pill: TreeQuery): number {
  const colon = pill.raw?.indexOf(':') ?? -1;
  return pill.type === 'entity' || colon < 0 ? pill.span.to : pill.span.from + colon + 1;
}
