import { isInternalUri } from '@globalise/common/uri';
import { escapePattern, type TreeQuery } from '@knaw-huc/searchfield';
import type { DocumentsSearch } from '../fields/fieldRegistry';

/**
 * What the value of a pill refers to: a record or concept that was picked from the suggestions,
 * or text as it was typed, possibly with wildcards
 */
export type PillValue =
  | { kind: 'record'; id: string; label: string }
  | { kind: 'text'; text: string; pattern?: string };

/** The value of a pill, when it is a single word, phrase, wildcard or picked suggestion */
export function toPillValue(clause: TreeQuery): PillValue | undefined {
  switch (clause.type) {
    case 'term':
    case 'phrase':
      return { kind: 'text', text: clause.value };
    case 'prefix-wildcard':
      return { kind: 'text', text: clause.value, pattern: `${escapePattern(clause.value)}*` };
    case 'wildcard':
      return { kind: 'text', text: clause.value, pattern: clause.value };
    case 'entity':
      return { kind: 'record', id: clause.id, label: clause.label };
    default:
      return undefined;
  }
}

/** The key under which what was looked up for a pill is kept */
export function toLookupKey(field: string, value: PillValue): string {
  return value.kind === 'record'
    ? `${field}|record|${value.id}`
    : `${field}|text|${(value.pattern ?? value.text).toLowerCase()}`;
}

/**
 * The parts of the id of a record. `https://id.globalise.nl/hdl:20.500.14722/place:GLOB2_894` is
 * the document `place:GLOB2_894` in its index, and `GLOB2_894` in the annotations of the text
 */
export function toRecordId(id: string): { documentId: string; localId: string } {
  const documentId = id.slice(id.lastIndexOf('/') + 1);
  return { documentId, localId: documentId.slice(documentId.indexOf(':') + 1) };
}

/**
 * Whether a picked record is one of ours. A place that the gazetteer does not have is picked by
 * its address elsewhere (`http://sws.geonames.org/2673730/`, from the filter of places): the
 * records name it by that address, and the texts by its name alone.
 */
export const isOwnRecord = (id: string) => !id.includes('://') || isInternalUri(id);

/**
 * Whether "any …" (`ship:*`) can be searched for a field. Not for records that are not annotated
 * themselves, and not for a concept field that also has a place in the text: "any concept" has no meaning
 */
export function canSearchAny(search: DocumentsSearch | undefined): boolean {
  switch (search?.by) {
    // A field that the documents don't search
    case undefined:
    case 'names':
    case 'annotationType':
    case 'token':
      return false;
    case 'concept':
      return Boolean(search.anyAnnotationType) || !search.token;
    default:
      return true;
  }
}
