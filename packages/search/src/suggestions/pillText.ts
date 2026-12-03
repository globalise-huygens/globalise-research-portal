import { encodeEntityToken } from '@knaw-huc/searchfield';

/** A picked record or concept as the search bar writes it: `@{person|person%3APerson_1|Jan%20Coen}` */
export function toPill(field: string, id: string, label: string): string {
  return encodeEntityToken({ type: field, id, label });
}

/** A field with a value as it is written in a query: `event:Payment`, `title:"Generale missive"` */
export function toFieldText(field: string, value: string): string {
  return `${field}:${quote(value)}`;
}

// A single word is written as it is; anything else between quotes
function quote(value: string): string {
  return /^[\p{L}\p{N}_-]+$/u.test(value) ? value : `"${value.replace(/[\\"]/g, '\\$&')}"`;
}
