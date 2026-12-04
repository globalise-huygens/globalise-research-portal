import { eventCategories, eventTypes, type EventCategoryKey, type EventType } from '../fields/annotationTypes';
import { matchScore } from './matchScore';
import type { FoundSuggestion, Hierarchy } from './suggestionTypes';

const field = 'event';
const categoryPrefix = 'category:';

/**
 * The event types and categories whose English or Dutch label fits the text: `betaling` finds
 * Payment and its category Possession, trade, finances; `trade` the category. Without a text: the categories,
 * as a way in.
 */
export function findEvents(text: string): FoundSuggestion[] {
  if (!text.trim()) {
    return categoryKeys.map(toCategorySuggestion);
  }
  const score = (names: string[]) => matchScore(names, text);
  const types = eventTypes
    .map((eventType) => ({ eventType, score: score([eventType.label, eventType.dutchLabel, eventType.type]) }))
    .filter((found) => found.score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ eventType }) => eventType);
  // The categories with a label that fits, and the categories of the types that fit: a level up
  const categories = categoryKeys.filter((key) =>
    score([eventCategories[key].label, eventCategories[key].dutchLabel]) > 0 || types.some(({ category }) => category === key));

  return [...types.map(toTypeSuggestion), ...categories.map(toCategorySuggestion)];
}

/** What is above and below an event type or category: a type has its category, a category its types */
export function getEventHierarchy(id: string): Hierarchy | undefined {
  if (id.startsWith(categoryPrefix)) {
    const key = categoryKeys.find((category) => category === id.slice(categoryPrefix.length));
    return key && {
      of: toCategorySuggestion(key),
      broader: [],
      // The dynamic events first, then the static events that they lead to
      narrower: eventTypes.filter(({ category }) => category === key).sort(byKind).map(toTypeSuggestion),
    };
  }
  const eventType = eventTypes.find(({ type }) => type === id);
  return eventType && {
    of: toTypeSuggestion(eventType),
    broader: eventType.category ? [toCategorySuggestion(eventType.category)] : [],
    narrower: [],
  };
}

const categoryKeys = Object.keys(eventCategories) as EventCategoryKey[];

const byKind = (a: EventType, b: EventType) => Number(Boolean(a.isState)) - Number(Boolean(b.isState));

function toTypeSuggestion({ type, label, dutchLabel, category, isState }: EventType): FoundSuggestion {
  return {
    field,
    id: type,
    label,
    also: dutchLabel,
    value: type,
    paths: category ? [[{ id: `${categoryPrefix}${category}`, label: eventCategories[category].label }]] : [],
    hasNarrower: false,
    isState: Boolean(isState),
  };
}

function toCategorySuggestion(key: EventCategoryKey): FoundSuggestion {
  const { label, dutchLabel } = eventCategories[key];
  return { field, id: `${categoryPrefix}${key}`, label, also: dutchLabel, value: label, paths: [], hasNarrower: true };
}
