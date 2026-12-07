import { parseObjectCardSplat, thesaurusBase } from '@globalise/common/uri';
import { pathSeparator } from '../fields/facets';

/**
 * The ways of the indexes. A field with a hierarchy holds every value as the way to it from broad
 * to narrow, `a|b|c`, and the index has every start of a way (`a`, `a|b`, `a|b|c`) in the field
 * with `.tree` after its name. So a start of a way is a level of a tree, and what has it is at
 * that level or below it.
 */

/** The levels of a way, from broad to narrow */
export const toLevels = (path: string) => path.split(pathSeparator);

/** The last level of a way: what the way leads to */
export function toLastLevel(path: string): string {
  return path.slice(path.lastIndexOf(pathSeparator) + 1);
}

/** The way to the level above, when there is one */
export function toParentPath(path: string): string | undefined {
  const end = path.lastIndexOf(pathSeparator);
  return end < 0 ? undefined : path.slice(0, end);
}

/** The id of a record of the thesaurus without what is before it: the part after `thesaurus:` */
export function toThesaurusId(address: string): string {
  return address.slice(address.lastIndexOf(':') + 1);
}

/** The address of the record of a concept, by its way in an index that names concepts by their id alone */
export const toConceptUri = (path: string) => `${thesaurusBase}${toThesaurusId(toLastLevel(path))}`;

/**
 * The address of the record that a way leads to, when its last level is the id of a record in its
 * index (`place:GLOB2_894`, `thesaurus:…`). A place outside the gazetteer, which is an address
 * elsewhere, has none.
 */
export function toRecordUri(path: string): string | undefined {
  const level = toLastLevel(toTreeLevel(path).path);
  return level.includes('/') ? undefined : parseObjectCardSplat(level) ?? undefined;
}

/**
 * A level that is a value itself (a person can be a *steward*, and a *steward's mate* below it)
 * has a row for itself among the rows below it. Its id is the way with nothing after it: `a|b|`.
 */
export const toOwnId = (path: string) => `${path}${pathSeparator}`;

/** The label of the row of a level itself, under its level: a steward, next to the kinds of steward */
export const ownLabel = 'not further specified';

/** The row of a level itself where its level is not above it: in the chip of a selected filter */
export const toOwnLabel = (label: string) => `${label}, ${ownLabel}`;

/** What a value of a tree stands for: a level with all below it, or the level itself */
export type TreeLevel = {
  path: string;
  // Without what is below it: the value is the row of a level itself
  itself: boolean;
};

export function toTreeLevel(value: string): TreeLevel {
  const itself = value.endsWith(pathSeparator);
  return { path: itself ? value.slice(0, -pathSeparator.length) : value, itself };
}

/**
 * What a row of a tree of records is, wherever it is in the tree: its record, or that record
 * itself. A concept with two broader concepts has two rows, which are ticked together: the
 * records with it have both ways to it.
 */
export function toRowKey(value: string): string {
  const { path, itself } = toTreeLevel(value);
  return itself ? toOwnId(toLastLevel(path)) : toLastLevel(path);
}

/** The field with the ways as text, in which a level is found anywhere in a way: `place` of `place.tree` */
export const toTextField = (treeField: string) => treeField.replace(/\.tree$/, '');
