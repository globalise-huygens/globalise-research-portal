import type { TreeQuery } from './types';

// Writes a query tree as query text, so that parsing the text gives the same tree. Fields are written
// by their name (`profession:`, not the alias `occupation:`), AND as a space, and brackets only where
// they are needed or help reading: `(peper OR nagelen) Banda`.
export default function printQuery(query: TreeQuery): string {
  const printed = printClause(query);
  if (query.boost === undefined) {return printed;}

  return isPrimitive(query) ? `${printed}^${query.boost}` : `(${printed})^${query.boost}`;
}

function printClause(query: TreeQuery): string {
  switch (query.type) {
    case 'and':
      return query.clauses.map((clause) => (clause.type === 'or' ? group(clause) : operand(clause))).join(' ');
    case 'or':
      return query.clauses.map(operand).join(' OR ');
    case 'not':
      return `NOT ${tight(query.clause)}`;
    case 'not-in':
      return `${tight(query.clause)} NOT IN ${tight(query.container)}`;
    case 'proximity':
      return `(${query.clauses.map(operand).join(' ')})~${query.distance}`;
    case 'term':
      return escapeWord(query.value);
    case 'phrase':
      return `"${query.value.replace(/["\\]/g, '\\$&')}"${query.proximity !== undefined ? `~${query.proximity}` : ''}`;
    case 'regex':
      return `/${query.value.replace(/\//g, '\\/')}/`;
    case 'prefix-wildcard':
      return `${escapeWord(query.value)}*`;
    case 'wildcard':
      return escapePattern(query.value);
    case 'fuzzy':
      return `${escapeWord(query.value)}~${query.distance ?? ''}`;
    case 'entity':
      return `@{${[query.entityType, query.id, query.label].map(encodeURIComponent).join('|')}}`;
    case 'field':
      return `${escapeWord(query.field)}:${isWord(query.clause) ? printQuery(query.clause) : group(query.clause)}`;
    case 'any':
      return `${escapeWord(query.field)}:*`;
    case 'year':
      return `${escapeWord(query.field)}:${query.from}${query.to !== query.from ? `-${query.to}` : ''}`;
    case 'near':
      return `near(${[...query.clauses.map(operand), query.distance].join(', ')})`;
    case 'containing':
    case 'notcontaining':
      return `${query.type}(${operand(query.container)}, ${operand(query.clause)})`;
  }
}

// A clause of AND, OR or a proximity group, or an argument of near( … ). OR binds tighter than the
// space between terms, so `slaa* OR slav* place:Batavia` needs no brackets; an AND inside an OR does.
function operand(query: TreeQuery): string {
  return query.type === 'and' && query.boost === undefined ? group(query) : printQuery(query);
}

// The clause of NOT, and either side of NOT IN: anything but a single term needs brackets
function tight(query: TreeQuery): string {
  return ['and', 'or', 'not-in'].includes(query.type) && query.boost === undefined ? group(query) : printQuery(query);
}

function group(query: TreeQuery): string {
  return `(${printQuery(query)})`;
}

// Written as one unit in the grammar, so a boost can follow without brackets
function isPrimitive(query: TreeQuery): boolean {
  return !['and', 'or', 'not', 'not-in'].includes(query.type);
}

// A field takes a word as it is, and anything else in brackets: `translation:((pepper cloves)~5)`.
// A boost right after the word would be the boost of the field, so a boosted word gets brackets too
function isWord(query: TreeQuery): boolean {
  return query.boost === undefined
    && ['term', 'phrase', 'regex', 'prefix-wildcard', 'wildcard', 'fuzzy', 'entity'].includes(query.type);
}

// `IN` too, because after a term `NOT IN` is read as one operator
const keywords = ['AND', 'OR', 'NOT', 'IN', 'near', 'containing', 'notcontaining'];

// A word, with the characters that would end it or make it a wildcard escaped
function escapeWord(value: string): string {
  const escaped = value.replace(/[\s()[\]{}"/~^:\\@,*?]/g, '\\$&');
  return keywords.includes(escaped) ? `\\${escaped}` : escaped;
}

// A wildcard pattern: its own escapes (`\*`) stay, other characters that would end the word get one
function escapePattern(pattern: string): string {
  return pattern.replace(/\\[\s\S]|[\s()[\]{}"/~^:@,]/g, (match) => (match.length === 2 ? match : `\\${match}`));
}
