import { getPresentationFamily, getSVGElement } from '@globalise/common';
import {
  svgConcept,
  svgEntityOrganisation,
  svgEntityPerson,
  svgEntityPlace,
  svgEntityShip,
  svgEvents,
  type EntityType,
} from '@globalise/design';
import { findField, toFieldName } from './fieldRegistry';

// The icons of the entity types that a field can be shown as, as in EntityIcon of @globalise/design
const icons: Partial<Record<EntityType, string>> = {
  person: svgEntityPerson,
  place: svgEntityPlace,
  ship: svgEntityShip,
  organisation: svgEntityOrganisation,
  polity: svgEntityOrganisation,
  concept: svgConcept,
  event: svgEvents,
};

/**
 * The entity type that a pill is shown as, by the type it was picked with: a field name or an alias
 * of it, regardless of case (`Person`, `occupation`)
 */
export function toEntityType(pillType: string): EntityType | undefined {
  const field = toFieldName(pillType);
  return field ? findField(field)?.shownAs : undefined;
}

/** The icon of a pill of this type */
export function getPillIcon(pillType: string): SVGElement | undefined {
  const entityType = toEntityType(pillType);
  const svg = entityType && icons[entityType];
  return svg ? getSVGElement(svg) : undefined;
}

/** The colour of a pill of this type: the colour of its annotations in the texts */
export function getPillColor(pillType: string): string | undefined {
  const entityType = toEntityType(pillType);
  return entityType ? `var(--annotation-${getPresentationFamily(entityType) ?? entityType})` : undefined;
}
