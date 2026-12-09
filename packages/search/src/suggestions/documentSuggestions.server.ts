import type { Client } from '@elastic/elasticsearch';
import type { AggregationsStringTermsAggregate, AggregationsStringTermsBucket } from '@elastic/elasticsearch/lib/api/types';
import { documentsIndex } from '../fields/tabs';
import countDocuments from './countDocuments.server';
import { toNameQuery } from './nameQuery';
import { toFieldText } from './pillText';
import type { FoundSuggestion } from './suggestionTypes';

/** The titles of documents with a word that starts with the text, each once, with how many documents have it */
export async function findTitles(elastic: Client, field: string, text: string, size: number): Promise<FoundSuggestion[]> {
  const result = await elastic.search<{ title?: string }>({
    index: documentsIndex,
    size: size * 4,
    _source: ['title'],
    query: toNameQuery(text),
  });
  const titles = [...new Set(result.hits.hits.flatMap((hit) => hit._source?.title ?? []))].slice(0, size);
  const counts = await countDocuments(elastic, titles.map((title) => toFieldText(field, title)));
  return titles.map((title, position) => ({ field, id: title, label: title, value: title, documents: counts[position] }));
}

/** The values of a field of the documents that start with the text, the most used first */
export async function findValues(elastic: Client, field: string, esField: string, text: string, size: number): Promise<FoundSuggestion[]> {
  const result = await elastic.search({
    index: documentsIndex,
    size: 0,
    query: { prefix: { [esField]: { value: text, case_insensitive: true } } },
    aggs: { values: { terms: { field: esField, size: 200 } } },
  });
  const buckets = (result.aggregations?.values as AggregationsStringTermsAggregate | undefined)?.buckets as AggregationsStringTermsBucket[] | undefined;
  // A document can have more values than the one that starts with the text
  return (buckets ?? [])
    .map((bucket) => ({ value: bucket.key as string, documents: bucket.doc_count }))
    .filter(({ value }) => value.toLowerCase().startsWith(text.toLowerCase()))
    .slice(0, size)
    .map(({ value, documents: count }) => ({ field, id: value, label: value, value, documents: count }));
}
