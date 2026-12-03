// The annotation types in the text of the documents index (`type:Place` in `annotatedText`), as found
// in the live index on 2 December 2026. The index does not hold the 79 event classes and 10
// categories of glob-portal-infomodel#149 yet, so each event type of the index is placed in the
// category of #149 that fits it best. This is provisional (DECISIONS.md, decision 31): when the index
// gets the classes and categories of #149, this list is the one place to change.

import type { AnnotationPresentationFamily } from '@globalise/common';

export type EventCategory = {
  label: string;
  dutchLabel: string;
};

export const eventCategories = {
  movement: { label: 'Movement & transport', dutchLabel: 'Verplaatsing en vervoer' },
  possession: { label: 'Possession & transfer', dutchLabel: 'Bezit en overdracht' },
  trade: { label: 'Trade & finance', dutchLabel: 'Handel en financiën' },
  communication: { label: 'Communication & meetings', dutchLabel: 'Communicatie en ontmoetingen' },
  relations: { label: 'Relations & agreements', dutchLabel: 'Relaties en afspraken' },
  office: { label: 'Office & employment', dutchLabel: 'Ambt en dienst' },
  coercion: { label: 'Coercion & punishment', dutchLabel: 'Dwang en straf' },
  conflict: { label: 'Conflict & violence', dutchLabel: 'Conflict en geweld' },
  illness: { label: 'Illness & death', dutchLabel: 'Ziekte en dood' },
  damage: { label: 'Damage & repair', dutchLabel: 'Schade en herstel' },
} as const satisfies Record<string, EventCategory>;

export type EventCategoryKey = keyof typeof eventCategories;

export type EventType = {
  // The annotation type in the index
  type: string;
  label: string;
  // Follows the Dutch labels of #149 where the type has a class there; the others are translated here
  dutchLabel: string;
  category?: EventCategoryKey;
};

export const eventTypes: readonly EventType[] = [
  { type: 'Voyage', label: 'Voyage', dutchLabel: 'Reis', category: 'movement' },
  { type: 'Move', label: 'Movement', dutchLabel: 'Verplaatsing', category: 'movement' },
  { type: 'PhysicalLocativeStatus', label: 'Presence at a place', dutchLabel: 'Aanwezigheid op een plaats', category: 'movement' },
  { type: 'Acquisition', label: 'Acquisition', dutchLabel: 'Verwerving', category: 'possession' },
  { type: 'DeclarativeAcquisition', label: 'Declared acquisition', dutchLabel: 'Verklaarde verwerving', category: 'possession' },
  { type: 'OwnershipStatus', label: 'Possession', dutchLabel: 'Bezit', category: 'possession' },
  { type: 'Payment', label: 'Payment', dutchLabel: 'Betaling', category: 'trade' },
  { type: 'Purchase', label: 'Purchase', dutchLabel: 'Aankoop', category: 'trade' },
  { type: 'Production', label: 'Production', dutchLabel: 'Productie', category: 'trade' },
  { type: 'ObligationStatus', label: 'Obligation', dutchLabel: 'Verplichting', category: 'trade' },
  { type: 'CorrespondenceEvent', label: 'Correspondence', dutchLabel: 'Correspondentie', category: 'communication' },
  { type: 'SpeechAct', label: 'Speech act', dutchLabel: 'Taalhandeling', category: 'communication' },
  { type: 'SocialRelationStatus', label: 'Relationship', dutchLabel: 'Relatie', category: 'relations' },
  { type: 'PromissoryAgreement', label: 'Agreement', dutchLabel: 'Overeenkomst', category: 'relations' },
  { type: 'PromissoryStatus', label: 'Promise', dutchLabel: 'Belofte', category: 'relations' },
  { type: 'DeclarativeJoining', label: 'Entering service', dutchLabel: 'In dienst treden', category: 'office' },
  { type: 'DeclarativeLeaving', label: 'Leaving service', dutchLabel: 'Uit dienst treden', category: 'office' },
  { type: 'ExerciseOfAuthority', label: 'Exercise of authority', dutchLabel: 'Uitoefening van gezag', category: 'office' },
  { type: 'ActOfAuthority', label: 'Act of authority', dutchLabel: 'Gezagshandeling', category: 'office' },
  { type: 'Attack', label: 'Attack', dutchLabel: 'Aanval', category: 'conflict' },
  { type: 'Destruction', label: 'Destruction', dutchLabel: 'Vernietiging', category: 'damage' },
  { type: 'IntentionalDestruction', label: 'Intentional destruction', dutchLabel: 'Opzettelijke vernietiging', category: 'damage' },
  { type: 'DestructivePhysicalModification', label: 'Damage', dutchLabel: 'Beschadiging', category: 'damage' },
  { type: 'Transformation', label: 'Transformation', dutchLabel: 'Verandering', category: 'damage' },
  // Too general for a category of #149
  { type: 'InternalChange', label: 'Internal change', dutchLabel: 'Interne verandering' },
  { type: 'InternalState', label: 'Internal state', dutchLabel: 'Interne toestand' },
  { type: 'SymbolicAct', label: 'Symbolic act', dutchLabel: 'Symbolische handeling' },
  { type: 'Event', label: 'Other event', dutchLabel: 'Overige gebeurtenis' },
];

export type EntityAnnotationType = {
  // The annotation type in the index
  type: string;
  label: string;
  // The colour that the viewer gives an entity of this type: a presentation family of the design
  family: AnnotationPresentationFamily;
};

// The annotation types that are no events: persons, places, things and measures. The index has one
// type for ships, documents and goods (the viewer knows them apart by their NER class), so these
// have the colour that the viewer gives an entity without a family
export const entityTypes: readonly EntityAnnotationType[] = [
  { type: 'Person', label: 'Person', family: 'person' },
  { type: 'Place', label: 'Place', family: 'location' },
  { type: 'Group', label: 'Organisation', family: 'organisation' },
  { type: 'TimeSpan', label: 'Date', family: 'date' },
  { type: 'Dimension', label: 'Quantity', family: 'commodity' },
  { type: 'HumanMadeObject', label: 'Ship or object', family: 'concept' },
  { type: 'PersistentItem', label: 'Object', family: 'concept' },
];

export const annotationTypes: readonly string[] = [...entityTypes, ...eventTypes].map(({ type }) => type);

const normalize = (text: string) => text.trim().toLowerCase();

/** The annotation type with this name, regardless of case: `place` is `Place` */
export function findAnnotationType(name: string): string | undefined {
  return annotationTypes.find((type) => normalize(type) === normalize(name));
}

/**
 * The annotation types of an event type or an event category, by name or label in English or Dutch:
 * `Payment`, `Betaling`, `Correspondence`, `Movement & transport`, `Handel en financiën`
 */
export function findEventTypes(value: string): string[] | undefined {
  const wanted = normalize(value);
  const eventType = eventTypes.find(({ type, label, dutchLabel }) =>
    [type, label, dutchLabel].some((name) => normalize(name) === wanted));
  if (eventType) {
    return [eventType.type];
  }
  const category = Object.entries(eventCategories)
    .find(([, { label, dutchLabel }]) => normalize(label) === wanted || normalize(dutchLabel) === wanted);
  return category && eventTypes.filter((type) => type.category === category[0]).map(({ type }) => type);
}

/** How a part of a text with annotations is shown: in the colour of an entity, or as an event */
export type AnnotationPresentation = {
  // What the annotations are, for a reader: "Place", "Payment"
  label: string;
  family: AnnotationPresentationFamily | 'event';
};

/**
 * How a part of a text with these annotation types is shown. An entity goes before an event, and
 * the entities in the order of their list, as a part has one colour.
 */
export function describeAnnotations(types: readonly string[]): AnnotationPresentation | undefined {
  const entities = entityTypes.filter(({ type }) => types.includes(type));
  const events = eventTypes.filter(({ type }) => types.includes(type));
  const family = entities[0]?.family ?? (events.length > 0 ? 'event' : undefined);
  return family && { family, label: [...entities, ...events].map(({ label }) => label).join(', ') };
}
