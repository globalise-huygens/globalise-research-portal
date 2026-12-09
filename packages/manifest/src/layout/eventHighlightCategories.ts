import { fetchJson } from '@globalise/common';
import { IconEvents } from '@globalise/design';
import { createElement } from 'react';
import type { EntityHighlightCategory } from './EntityHighlightMenu';

export const eventVocabulary = 'https://w3id.org/globalise/ontology/events/';
export const eventHighlightKey = (uri: string) => `event-class:${uri}` as const;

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
  const genericEventKey = eventHighlightKey(`${eventVocabulary}Event`);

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
    id: eventHighlightKey(id),
    highlightKey: eventHighlightKey(id),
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
  const page = '/content/event-ontology';
  const className = uri.slice(eventVocabulary.length);
  return documentedEventClasses.has(className) ? `${page}#${className}` : page;
}

// Explicit class anchors in content/pages/research-responsibly/data/event-ontology.md.
const documentedEventClasses = new Set([
  'AlteringARelationship', 'Arriving', 'Attacking', 'BeginningARelationship',
  'BeginningContractualAgreement', 'BeingAtAPlace', 'BeingAtPeace',
  'BeingDamaged', 'BeingDead', 'BeingDestroyed', 'BeingEmployed',
  'BeingInARelationship', 'BeingInConflict', 'BeingInDebt', 'BeingLeader',
  'Besieging', 'Buying', 'ChangeOfPossession', 'Collaboration',
  'Communication', 'Damaging', 'Decreasing', 'Destroying', 'Dying',
  'Encounter', 'EndingARelationship', 'EndingConflict',
  'EndingContractualAgreement', 'Enslaving', 'ExtendingContractualAgreement',
  'FallingIll', 'FinancialTransaction', 'ForceToAct', 'Getting', 'Giving',
  'HavingAMedicalCondition', 'HavingContractualAgreement',
  'HavingInPossession', 'Healing', 'Increasing', 'InternalChange',
  'Invasion', 'JoiningAnOrganization', 'Killing', 'Leaving',
  'LeavingAnOrganization', 'LosingPossession', 'Mismanagement', 'Mutiny',
  'Occupation', 'Production', 'Punishing', 'QuantityChange',
  'RelationshipChange', 'Repairing', 'Replacing', 'Request', 'ScalarChange',
  'Selling', 'Sinking', 'SocialInteraction', 'StartingAWar',
  'StartingConflict', 'TakingUnderControl', 'Trade', 'Translocation',
  'Transportation', 'Unrest', 'Uprising', 'ViolentContest', 'Visit',
  'Voyage',
]);
