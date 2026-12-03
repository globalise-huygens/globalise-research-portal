import type { Client } from '@elastic/elasticsearch';
import type { RecordIndex } from '../fields/fieldRegistry';
import { toLookupKey } from '../indices/documents/pills';
import countDocuments from './countDocuments.server';
import { findMatchingName, matchScore } from './matchScore';
import { toNameQuery } from './nameQuery';
import { toPill } from './pillText';
import type { FoundSuggestion } from './suggestionTypes';

type RecordSource = {
  title?: string[];
  label?: string;
};

// More than are shown: the records that are found in the most documents are picked from these.
// At least this many, and three for each one that is shown
const minimumCandidates = 12;
const candidatesPerShown = 3;

// The index does not say how often a record is found in the documents, and counting takes a
// search per record. So of all records with the name, the ones that the reference data knows the
// most about are counted: a person with many places and dates is found more often than one without
const mostKnown = "doc['place'].size() + (doc.containsKey('dateBegin') ? doc['dateBegin'].size() : 0)";
// As many names of a record as the search uses (resolveQuery)
const maxNames = 200;

/**
 * The records with a name that starts with the text, or has a word that does: `swaard` finds
 * Hendrick Swaardecroon, and `hendrick swaa` too. The ones that are found in the most documents
 * come first, so that a well-known person is not lost among others with the same name.
 */
export default async function findRecords(
  elastic: Client, field: string, index: RecordIndex, text: string, size: number,
): Promise<FoundSuggestion[]> {
  const result = await elastic.search<RecordSource>({
    index,
    size: Math.max(minimumCandidates, size * candidatesPerShown),
    _source: ['title', 'label'],
    query: { script_score: { query: toNameQuery(text), script: { source: mostKnown } } },
  });
  const records = result.hits.hits.map((hit) => {
    const names = hit._source?.title ?? [];
    const label = toPreferredLabel(hit._source ?? {}, text) ?? hit._id!;
    return { id: hit._id!, label, names, also: toOtherName(label, names, text) };
  });
  // The names of each record are here already: the search looks them up by the id of the pill
  const names = Object.fromEntries(records.map(({ id, label, names: known }) =>
    [toLookupKey(field, { kind: 'record', id, label }), known.length > 0 ? [...new Set(known)].slice(0, maxNames) : [label]]));
  const counts = await countDocuments(elastic, records.map(({ id, label }) => toPill(field, id, label)), { concepts: {}, names });

  const suggestions = records
    .map(({ id, label, names, also }, position) => ({
      suggestion: { field, id, label, also, documents: counts[position] },
      score: matchScore([label, ...names], text),
    }))
    .sort((a, b) => b.suggestion.documents - a.suggestion.documents || b.score - a.score)
    .slice(0, size)
    .map(({ suggestion }) => suggestion);
  return tellApart(suggestions);
}

// Records with the same name, such as the ships called Zeelandia, each get their id next to it
function tellApart(suggestions: FoundSuggestion[]): FoundSuggestion[] {
  const isShared = (label: string) => suggestions.filter((suggestion) => suggestion.label === label).length > 1;
  return suggestions.map((suggestion) =>
    (isShared(suggestion.label) ? { ...suggestion, also: suggestion.id.slice(suggestion.id.indexOf(':') + 1) } : suggestion));
}

/**
 * The preferred label of a record. The index has it in `label`, except for persons: there it is
 * "Person Identified by Person_26454". For those the name that matches the text stands in, or the
 * first name: the same fallback as the prototype had (DECISIONS.md, task 5).
 */
export function toPreferredLabel({ label, title = [] }: RecordSource, text: string): string | undefined {
  return label && !isPlaceholder(label) ? label : findMatchingName(title, text) ?? title[0];
}

const isPlaceholder = (label: string) => /^\w+ Identified by /.test(label);

// The name that matched what was typed, when the label does not show it
function toOtherName(label: string, names: string[], text: string): string | undefined {
  if (matchScore([label], text) > 0) {
    return undefined;
  }
  return findMatchingName(names.filter((name) => name !== label), text);
}
