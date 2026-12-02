// The annotation types in the text of the documents index (`type:Place` in `annotatedText`), as found
// in the live index on 2 December 2026. The index does not hold the 79 event classes and 10
// categories of glob-portal-infomodel#149 yet, so each event type of the index is placed in the
// category of #149 that fits it best. This is provisional (DECISIONS.md, decision 31): when the index
// gets the classes and categories of #149, this list is the one place to change.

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
  category?: EventCategoryKey;
};

export const eventTypes: readonly EventType[] = [
  { type: 'Voyage', label: 'Voyage', category: 'movement' },
  { type: 'Move', label: 'Movement', category: 'movement' },
  { type: 'PhysicalLocativeStatus', label: 'Presence at a place', category: 'movement' },
  { type: 'Acquisition', label: 'Acquisition', category: 'possession' },
  { type: 'DeclarativeAcquisition', label: 'Declared acquisition', category: 'possession' },
  { type: 'OwnershipStatus', label: 'Possession', category: 'possession' },
  { type: 'Payment', label: 'Payment', category: 'trade' },
  { type: 'Purchase', label: 'Purchase', category: 'trade' },
  { type: 'Production', label: 'Production', category: 'trade' },
  { type: 'ObligationStatus', label: 'Obligation', category: 'trade' },
  { type: 'CorrespondenceEvent', label: 'Correspondence', category: 'communication' },
  { type: 'SpeechAct', label: 'Speech act', category: 'communication' },
  { type: 'SocialRelationStatus', label: 'Relationship', category: 'relations' },
  { type: 'PromissoryAgreement', label: 'Agreement', category: 'relations' },
  { type: 'PromissoryStatus', label: 'Promise', category: 'relations' },
  { type: 'DeclarativeJoining', label: 'Entering service', category: 'office' },
  { type: 'DeclarativeLeaving', label: 'Leaving service', category: 'office' },
  { type: 'ExerciseOfAuthority', label: 'Exercise of authority', category: 'office' },
  { type: 'ActOfAuthority', label: 'Act of authority', category: 'office' },
  { type: 'Attack', label: 'Attack', category: 'conflict' },
  { type: 'Destruction', label: 'Destruction', category: 'damage' },
  { type: 'IntentionalDestruction', label: 'Intentional destruction', category: 'damage' },
  { type: 'DestructivePhysicalModification', label: 'Damage', category: 'damage' },
  { type: 'Transformation', label: 'Transformation', category: 'damage' },
  // Too general for a category of #149
  { type: 'InternalChange', label: 'Internal change' },
  { type: 'InternalState', label: 'Internal state' },
  { type: 'SymbolicAct', label: 'Symbolic act' },
  { type: 'Event', label: 'Other event' },
];

// The annotation types that are no events: persons, places, things and measures
export const entityAnnotationTypes = [
  'Person', 'Place', 'Group', 'HumanMadeObject', 'PersistentItem', 'Dimension', 'TimeSpan',
] as const;

export const annotationTypes: readonly string[] = [...entityAnnotationTypes, ...eventTypes.map(({ type }) => type)];

const normalize = (text: string) => text.trim().toLowerCase();

/** The annotation type with this name, regardless of case: `place` is `Place` */
export function findAnnotationType(name: string): string | undefined {
  return annotationTypes.find((type) => normalize(type) === normalize(name));
}

/**
 * The annotation types of an event type or an event category, by name or label in English or Dutch:
 * `Payment`, `Correspondence`, `Movement & transport`, `Handel en financiën`
 */
export function findEventTypes(value: string): string[] | undefined {
  const wanted = normalize(value);
  const eventType = eventTypes.find(({ type, label }) => normalize(type) === wanted || normalize(label) === wanted);
  if (eventType) {
    return [eventType.type];
  }
  const category = Object.entries(eventCategories)
    .find(([, { label, dutchLabel }]) => normalize(label) === wanted || normalize(dutchLabel) === wanted);
  return category && eventTypes.filter((type) => type.category === category[0]).map(({ type }) => type);
}
