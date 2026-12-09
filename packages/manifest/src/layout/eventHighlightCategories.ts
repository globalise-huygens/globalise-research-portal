import { fetchJson } from '@globalise/common';
import { getEventClassCategory } from '@globalise/common/annotation';
import { IconEvents } from '@globalise/design';
import { createElement } from 'react';
import type { EntityHighlightCategory } from './EntityHighlightMenu';

export const eventVocabulary = 'https://w3id.org/globalise/ontology/events/';

type EventClass = {
  '@id': string;
  '@type'?: string | string[];
  'rdfs:label'?: string;
  'rdfs:comment'?: string;
  'rdfs:subClassOf'?: { '@id': string } | { '@id': string }[];
};

export async function loadEventHighlightCategories(
  signal?: AbortSignal,
): Promise<EntityHighlightCategory[]> {
  const data = await fetchJson<{ '@graph': EventClass[] }>(eventVocabulary, {
    signal, headers: { Accept: 'application/ld+json' },
  });
  const classes = data['@graph'].filter((node) =>
    node['@id']?.startsWith(eventVocabulary)
    && [node['@type']].flat().includes('owl:Class'));
  const ids = new Set(classes.map((node) => node['@id']));
  const roots = classes.filter((node) => !parentIds(node, ids).length);
  const categories = roots.map((node) => buildCategory(node, classes, ids));
  const genericEventKey = getEventClassCategory(`${eventVocabulary}Event`);

  // The menu's Events group already represents the ontology's generic root.
  return categories.flatMap((category) => {
    if (category.id !== genericEventKey) {
      return [category];
    }
    return (category.subcategories ?? []).filter(({ id }) =>
      id !== genericEventKey);
  }).sort((a, b) => a.label.localeCompare(b.label));
}

function parentIds(node: EventClass, ids: Set<string>): string[] {
  const parents = [node['rdfs:subClassOf']].flat();
  return parents.flatMap((parent) =>
    parent && ids.has(parent['@id']) ? [parent['@id']] : []);
}

function buildCategory(
  node: EventClass,
  classes: EventClass[],
  ids: Set<string>,
  ancestors = new Set<string>(),
): EntityHighlightCategory {
  const id = node['@id'];
  const path = new Set([...ancestors, id]);
  const children = classes.filter((child) => !path.has(child['@id'])
    && parentIds(child, ids).includes(id));
  const label = node['rdfs:label'] ?? id.slice(eventVocabulary.length);
  const definition = node['rdfs:comment'];
  const category: EntityHighlightCategory = {
    id: getEventClassCategory(id),
    highlightKey: getEventClassCategory(id),
    label,
    family: 'event',
    icon: createElement(IconEvents, { 'aria-hidden': true }),
    previewCard: {
      type: 'event',
      title: label,
      openFullCardHref: getEventDefinitionHref(id),
      openFullCardLabel: 'Read about this event class',
      icon: createElement(IconEvents, { 'aria-hidden': true }),
      properties: definition
        ? [{ label: 'Definition', value: definition }] : [],
    },
  };
  if (children.length) {
    category.subcategories = children
      .map((child) => buildCategory(child, classes, ids, path))
      .sort((a, b) => a.label.localeCompare(b.label));
  }
  return category;
}

// Classes without an anchor in the event-ontology content page open at the top of the page
function getEventDefinitionHref(uri: string): string {
  return `/content/event-ontology#${uri.slice(eventVocabulary.length)}`;
}
