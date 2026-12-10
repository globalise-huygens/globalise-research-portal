import { fetchJson, getJsonUrl, getValue } from '@globalise/common';
import { getEventClassCategory } from '@globalise/common/annotation';
import { createObjectCardPath, thesaurusBase } from '@globalise/common/uri';
import { IconEvents } from '@globalise/design';
import {
  getConceptLabel,
  matchUri,
  type SkosConcept,
} from '@globalise/object-card';
import { createElement } from 'react';
import type { EntityHighlightCategory } from './EntityHighlightMenu';

export const eventVocabulary = 'https://w3id.org/globalise/ontology/events/';
const eventCategoriesUri = `${thesaurusBase}cea4641a-0186-429a-8350-c8d1e101a142`;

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
  const [ontology, categories] = await Promise.all([
    fetchJson<{ '@graph': EventClass[] }>(eventVocabulary, {
      signal, headers: { Accept: 'application/ld+json' },
    }),
    loadEventCategoryConcepts(signal),
  ]);
  const classes = ontology['@graph'].filter((node) =>
    node['@id']?.startsWith(eventVocabulary)
    && [node['@type']].flat().includes('owl:Class'));
  const classesByUri = new Map(classes.map((node) => [node['@id'], node]));
  const mappedUris = new Set<string>();
  const groups = categories.map((concept): EntityHighlightCategory => {
    const members = (concept.narrowMatch ?? []).map((match) => {
      const uri = matchUri(match);
      mappedUris.add(uri);
      return classesByUri.get(uri) ?? { '@id': uri };
    });
    const label = getConceptLabel(concept);
    const definition = getValue(concept.definition);
    return {
      id: concept.id,
      label,
      family: 'event',
      icon: createElement(IconEvents, { 'aria-hidden': true }),
      previewCard: {
        type: 'event',
        title: label,
        icon: createElement(IconEvents, { 'aria-hidden': true }),
        openFullCardHref: createObjectCardPath(concept.id) ?? undefined,
        openFullCardLabel: 'Open event category concept',
        properties: definition
          ? [{ label: 'Definition', value: definition }] : [],
      },
      subcategories: buildClassTree(members),
    };
  });

  // Keep classes missing from the published mapping independently selectable.
  const unmapped = classes.filter((node) =>
    !mappedUris.has(node['@id'])
    && node['@id'] !== `${eventVocabulary}Event`);
  return [...groups, ...buildClassTree(unmapped)];
}

async function loadEventCategoryConcepts(signal?: AbortSignal) {
  const root = await fetchJson<SkosConcept>(getJsonUrl(eventCategoriesUri), {
    signal,
  });
  return Promise.all((root.narrower ?? []).map(({ id }) =>
    fetchJson<SkosConcept>(getJsonUrl(id), { signal })));
}

function buildClassTree(classes: EventClass[]): EntityHighlightCategory[] {
  const ids = new Set(classes.map((node) => node['@id']));
  return classes.filter((node) => !parentIds(node, ids).length)
    .map((node) => buildCategory(node, classes, ids))
    .sort((a, b) => a.label.localeCompare(b.label));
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

function getEventDefinitionHref(uri: string): string {
  return `/content/event-ontology#${uri.slice(eventVocabulary.length)}`;
}
