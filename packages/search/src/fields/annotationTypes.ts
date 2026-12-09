// The annotation types in the text of the documents index, as found in the live index on 9 December
// 2026. The text has a token for each of them at every word that is tagged: `ner:Place` for a
// thing, `event:Payment` for an event (`toAnnotationToken`). The index has the 28 event types of
// an earlier version of the event ontology, not its classes of today. Each type is placed in the
// one of the seven categories of the event ontology that fits it best: the categories, their
// labels and their order are those of the content page `event-ontology` (4 December 2026;
// DECISIONS.md, decision 186).
// When the index gets the classes of the ontology, this list is the one place to change.

export type EventCategory = {
  label: string;
  dutchLabel: string;
};

export const eventCategories = {
  movement: { label: 'Movement & transport', dutchLabel: 'Verplaatsing en vervoer' },
  possession: { label: 'Possession, trade, finances', dutchLabel: 'Bezit, handel, financiën' },
  communication: { label: 'Communication & meetings', dutchLabel: 'Communicatie en ontmoetingen' },
  relations: { label: 'Relations, employment, leadership', dutchLabel: 'Relaties, beroep, leiderschap' },
  coercion: { label: 'Coercion, control, punishment', dutchLabel: 'Dwang, controle, bestraffing' },
  conflict: { label: 'Conflict & violence', dutchLabel: 'Conflict en geweld' },
  condition: { label: 'Improvement & deterioration', dutchLabel: 'Verbetering en verslechtering' },
} as const satisfies Record<string, EventCategory>;

export type EventCategoryKey = keyof typeof eventCategories;

export const eventCategoryKeys = Object.keys(eventCategories) as EventCategoryKey[];

export type EventType = {
  // The annotation type in the index
  type: string;
  label: string;
  // Follows the Dutch labels of the event ontology where the type has a class there; the others are translated here
  dutchLabel: string;
  category?: EventCategoryKey;
  // A static event: a situation that holds for some time (a presence at a place, a possession).
  // The other types are dynamic events, which change such a situation, and lead to the static
  // event of their category (the event ontology, on the content page `event-ontology`)
  isState?: true;
};

export const eventTypes: readonly EventType[] = [
  { type: 'Voyage', label: 'Voyage', dutchLabel: 'Reis', category: 'movement' },
  { type: 'Move', label: 'Movement', dutchLabel: 'Verplaatsing', category: 'movement' },
  { type: 'PhysicalLocativeStatus', label: 'Presence at a place', dutchLabel: 'Aanwezigheid op een plaats', category: 'movement', isState: true },
  { type: 'Acquisition', label: 'Acquisition', dutchLabel: 'Verwerving', category: 'possession' },
  { type: 'DeclarativeAcquisition', label: 'Declared acquisition', dutchLabel: 'Verklaarde verwerving', category: 'possession' },
  { type: 'Payment', label: 'Payment', dutchLabel: 'Betaling', category: 'possession' },
  { type: 'Purchase', label: 'Purchase', dutchLabel: 'Aankoop', category: 'possession' },
  { type: 'Production', label: 'Production', dutchLabel: 'Productie', category: 'possession' },
  { type: 'OwnershipStatus', label: 'Possession', dutchLabel: 'Bezit', category: 'possession', isState: true },
  { type: 'ObligationStatus', label: 'Obligation', dutchLabel: 'Verplichting', category: 'possession', isState: true },
  { type: 'CorrespondenceEvent', label: 'Correspondence', dutchLabel: 'Correspondentie', category: 'communication' },
  { type: 'SpeechAct', label: 'Speech act', dutchLabel: 'Taalhandeling', category: 'communication' },
  { type: 'PromissoryAgreement', label: 'Agreement', dutchLabel: 'Overeenkomst', category: 'relations' },
  { type: 'DeclarativeJoining', label: 'Entering service', dutchLabel: 'In dienst treden', category: 'relations' },
  { type: 'DeclarativeLeaving', label: 'Leaving service', dutchLabel: 'Uit dienst treden', category: 'relations' },
  { type: 'ExerciseOfAuthority', label: 'Exercise of authority', dutchLabel: 'Uitoefening van gezag', category: 'relations' },
  { type: 'ActOfAuthority', label: 'Act of authority', dutchLabel: 'Gezagshandeling', category: 'relations' },
  { type: 'SocialRelationStatus', label: 'Relationship', dutchLabel: 'Relatie', category: 'relations', isState: true },
  { type: 'PromissoryStatus', label: 'Promise', dutchLabel: 'Belofte', category: 'relations', isState: true },
  { type: 'Attack', label: 'Attack', dutchLabel: 'Aanval', category: 'conflict' },
  { type: 'Destruction', label: 'Destruction', dutchLabel: 'Vernietiging', category: 'condition' },
  { type: 'IntentionalDestruction', label: 'Intentional destruction', dutchLabel: 'Opzettelijke vernietiging', category: 'condition' },
  { type: 'DestructivePhysicalModification', label: 'Damage', dutchLabel: 'Beschadiging', category: 'condition' },
  { type: 'Transformation', label: 'Transformation', dutchLabel: 'Verandering', category: 'condition' },
  { type: 'InternalChange', label: 'Internal change', dutchLabel: 'Interne verandering', category: 'condition' },
  { type: 'InternalState', label: 'Internal state', dutchLabel: 'Interne toestand', category: 'condition', isState: true },
  // Too general for a category of the ontology
  { type: 'SymbolicAct', label: 'Symbolic act', dutchLabel: 'Symbolische handeling' },
  { type: 'Event', label: 'Other event', dutchLabel: 'Overige gebeurtenis' },
];

// The annotation types that are no events: persons, places, things and measures
const entityAnnotationTypes = [
  'Person', 'Place', 'Group', 'HumanMadeObject', 'PersistentItem', 'Dimension', 'TimeSpan',
] as const;

export const annotationTypes: readonly string[] = [...entityAnnotationTypes, ...eventTypes.map(({ type }) => type)];

const eventTypeNames: ReadonlySet<string> = new Set(eventTypes.map(({ type }) => type));

/**
 * The token of an annotation type in the text of a document: `ner:Place` for a thing that is
 * named, `event:Payment` for an event. The one place that knows how the index writes them.
 */
export function toAnnotationToken(type: string): string {
  return `${eventTypeNames.has(type) ? 'event' : 'ner'}:${type}`;
}

const normalize = (text: string) => text.trim().toLowerCase();

/** The annotation type with this name, regardless of case: `place` is `Place` */
export function findAnnotationType(name: string): string | undefined {
  return annotationTypes.find((type) => normalize(type) === normalize(name));
}

/** The event type with this name or label in English or Dutch: `Payment`, `Betaling`, `Correspondence` */
export function findEventType(value: string): EventType | undefined {
  const wanted = normalize(value);
  return eventTypes.find(({ type, label, dutchLabel }) => [type, label, dutchLabel].some((name) => normalize(name) === wanted));
}

/** The event category with this label in English or Dutch: `Movement & transport`, `Bezit, handel, financiën` */
export function findEventCategory(value: string): EventCategoryKey | undefined {
  const wanted = normalize(value);
  return eventCategoryKeys.find((key) =>
    [eventCategories[key].label, eventCategories[key].dutchLabel].some((label) => normalize(label) === wanted));
}

/** The annotation types of an event type or an event category, by any of the names above */
export function findEventTypes(value: string): string[] | undefined {
  const eventType = findEventType(value);
  if (eventType) {
    return [eventType.type];
  }
  const category = findEventCategory(value);
  return category && eventTypes.filter((type) => type.category === category).map(({ type }) => type);
}
