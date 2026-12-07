import type { Client } from '@elastic/elasticsearch';
import { type FieldDefinition, fieldRegistry, findField } from '../fields/fieldRegistry';
import { findConcepts, getConceptHierarchy } from './conceptSuggestions.server';
import countDocuments from './countDocuments.server';
import { findTitles, findValues } from './documentSuggestions.server';
import { findEvents, getEventHierarchy } from './eventSuggestions';
import { toFieldText } from './pillText';
import findRecords from './recordSuggestions.server';
import { maxMore, minimumLength, noSuggestions } from './suggestionTypes';
import type { FoundSuggestion, Hierarchy, SuggestRequest, SuggestResponse, SuggestionGroup } from './suggestionTypes';

// Per group when every kind of suggestion is shown, and when a field is given. A longer list,
// which is asked for at the end of a list, is three times as long, and can be asked for again
const sizeAmongOthers = 3;
const sizeForField = 10;
const toSize = (size: number, more = 0) => size * 3 ** Math.min(more, maxMore);

// The fields that are suggested for words without a field: the records, the thesaurus as a whole,
// the events and the titles. The other concept fields (occupation, status, …) show the same
// concepts as the thesaurus does, and `origin:` the same places as `place:`
const fieldsForWords = fieldRegistry.filter((field) => {
  const { kind, suggest } = field;
  return suggest && (suggest.from !== 'concepts' || kind === 'concept') && suggest.from !== 'values' && !hasRecordsOfItsThing(field);
});

// Whether a field takes its suggestions from the same records as the field that it belongs to
function hasRecordsOfItsThing({ partOf, suggest }: FieldDefinition): boolean {
  const ofThing = partOf ? findField(partOf)?.suggest : undefined;
  return suggest?.from === 'records' && ofThing?.from === 'records' && ofThing.index === suggest.index;
}

/**
 * The suggestions for what is typed in the search bar. After `field:` only those of that field;
 * for words without a field those of every kind, grouped by field. With `open`, what is above and
 * below a concept or event.
 */
export default async function findSuggestions(elastic: Client, request: SuggestRequest): Promise<SuggestResponse> {
  const text = request.text.trim();
  if (request.open) {
    const field = findField(request.open.field);
    return { text, groups: [], hierarchy: field && await getHierarchy(elastic, field, request.open.id) };
  }
  const canHaveMore = (request.more ?? 0) < maxMore;
  if (request.field) {
    const field = findField(request.field);
    return field ? suggestForField(elastic, field, text, { size: toSize(sizeForField, request.more), canHaveMore }) : noSuggestions(text);
  }
  return suggestForWords(elastic, text, { size: toSize(sizeAmongOthers, request.more), canHaveMore });
}

// How long the list of a group is, and whether a longer one can be asked for
type Length = { size: number; canHaveMore: boolean };

// A group that is as long as was asked for can have more
const hasMore = (groups: SuggestionGroup[], { size, canHaveMore }: Length) =>
  (canHaveMore && groups.some(({ suggestions }) => suggestions.length >= size)) || undefined;

async function suggestForField(elastic: Client, field: FieldDefinition, text: string, length: Length): Promise<SuggestResponse> {
  // Without a text only what has a hierarchy has something to show: the way in from the top
  const startsAtTop = !text && (field.suggest?.from === 'concepts' || field.suggest?.from === 'events');
  if (text.length < minimumLength && !startsAtTop) {
    return noSuggestions(text);
  }
  const suggestions = await findForField(elastic, field, text, { size: length.size, keepUnused: field.kind === 'concept' });
  // Around the best match that a search finds something for
  const best = text ? suggestions.find(({ thesaurusOnly }) => !thesaurusOnly) : undefined;
  const hierarchy = best && (best.paths?.length || best.hasNarrower) ? await getHierarchy(elastic, field, best.id) : undefined;
  const groups = toGroups(field, suggestions);
  // The top of a hierarchy, which is listed without a text, is all of it
  return { text, groups, hierarchy, hasMore: text ? hasMore(groups, length) : undefined };
}

// For the words as they are typed, and when nothing has a name with all of them, for the last word
async function suggestForWords(elastic: Client, text: string, length: Length): Promise<SuggestResponse> {
  const lastWord = text.split(/\s+/).pop() ?? '';
  for (const tried of new Set([text, lastWord])) {
    if (tried.length >= minimumLength) {
      const found = await Promise.allSettled(fieldsForWords.map(async (field) =>
        toGroups(field, await findForField(elastic, field, tried, { size: length.size, keepUnused: false }))));
      const groups = found.flatMap((group) => (group.status === 'fulfilled' ? group.value : []));
      if (groups.length > 0) {
        return { text: tried, groups, hasMore: hasMore(groups, length) };
      }
    }
  }
  return noSuggestions(text);
}

async function findForField(
  elastic: Client, field: FieldDefinition, text: string, { size, keepUnused }: { size: number; keepUnused: boolean },
): Promise<FoundSuggestion[]> {
  const source = field.suggest;
  switch (source?.from) {
    case 'records':
      return findRecords(elastic, field.name, source.index, text, size);
    case 'concepts':
      return findConcepts(elastic, { name: field.name, paths: source.paths }, text, { size, keepUnused });
    case 'events':
      return (await countEvents(elastic, findEvents(text))).slice(0, size);
    case 'titles':
      return findTitles(elastic, field.name, text, size);
    case 'values':
      return findValues(elastic, field.name, source.field, text, size);
    default:
      return [];
  }
}

async function getHierarchy(elastic: Client, field: FieldDefinition, id: string): Promise<Hierarchy | undefined> {
  const source = field.suggest;
  if (source?.from === 'concepts') {
    return getConceptHierarchy(elastic, { name: field.name, paths: source.paths }, id);
  }
  const hierarchy = source?.from === 'events' ? getEventHierarchy(id) : undefined;
  if (!hierarchy) {
    return undefined;
  }
  const [[of], broader, narrower] = await Promise.all([
    countEvents(elastic, [hierarchy.of], { keepUnused: true }),
    countEvents(elastic, hierarchy.broader),
    countEvents(elastic, hierarchy.narrower),
  ]);
  return { of, broader, narrower };
}

// The events with the number of documents a search for each finds; those that find nothing are left out
async function countEvents(elastic: Client, events: FoundSuggestion[], { keepUnused = false } = {}): Promise<FoundSuggestion[]> {
  const counts = await countDocuments(elastic, events.map(({ field, value = '' }) => toFieldText(field, value)));
  return events
    .map((event, position) => ({ ...event, documents: counts[position] }))
    .filter(({ documents }) => keepUnused || documents > 0);
}

const toGroups = (field: FieldDefinition, suggestions: FoundSuggestion[]): SuggestionGroup[] =>
  (suggestions.length > 0 ? [{ field: field.name, suggestions }] : []);
