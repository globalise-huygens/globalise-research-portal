import { fetchJson } from '@globalise/common';
import type { EntityHighlightCategory } from './EntityHighlightMenu';

export const eventVocabulary = 'https://w3id.org/globalise/ontology/events/';
export const eventHighlightKey = (uri: string) => `event-class:${uri}` as const;

type EventClass = {
  '@id': string;
  '@type'?: string | string[];
  'rdfs:label'?: string;
  'rdfs:subClassOf'?: { '@id': string } | { '@id': string }[];
};

export async function loadEventHighlightCategories(signal?: AbortSignal): Promise<EntityHighlightCategory[]> {
  const data = await fetchJson<{ '@graph': EventClass[] }>(eventVocabulary, {
    signal, headers: { Accept: 'application/ld+json' },
  });
  const classes = data['@graph'].filter((node) =>
    node['@id']?.startsWith(eventVocabulary)
    && [node['@type']].flat().includes('owl:Class'));
  const ids = new Set(classes.map((node) => node['@id']));
  function parents(node: EventClass) {
    return [node['rdfs:subClassOf']].flat().filter((parent) => parent && ids.has(parent['@id']));
  }
  function category(node: EventClass, ancestors = new Set<string>()): EntityHighlightCategory {
    const path = new Set([...ancestors, node['@id']]);
    const children = classes.filter((child) => !path.has(child['@id'])
      && parents(child).some((parent) => parent?.['@id'] === node['@id']));
    // Include the parent class itself: annotations can use broad classes too.
    return {
      id: eventHighlightKey(node['@id']),
      label: node['rdfs:label'] ?? node['@id'].slice(eventVocabulary.length),
      family: 'event',
      subcategories: children.length ? [
        { id: eventHighlightKey(node['@id']), label: 'This class', family: 'event' },
        ...children.map((child) => category(child, path)),
      ] : undefined,
    };
  }
  return classes.filter((node) => !parents(node).length)
    .sort((a, b) => (a['rdfs:label'] ?? a['@id']).localeCompare(b['rdfs:label'] ?? b['@id']))
    .map((node) => category(node));
}
