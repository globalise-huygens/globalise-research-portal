import { z } from 'zod';
import { createServerFn } from '@tanstack/react-start';
import { defaultSearchPageSize, searchPageSizes } from '@globalise/router';
import elastic from './client.server';
import { validateFacets, getSearchQuery, GlobaliseSearchStateSchema } from './elastic.server';
import findLabels from './findLabels';
import findParents from './findParents';
import { maxResultWindow } from './resultWindow';
import { failIfNotWhole, searchTimeout, toTimeoutMessage } from './searchMessages';

import type { DocumentIndexModel, SearchIndexQuery } from '../indices/indexTypes';
import { indices, indexKeys } from '../indices';
import { sorts, toElasticSort, toSort } from '../indices/sorts';

const SearchRequestSchema = GlobaliseSearchStateSchema.extend({
  index: z.enum(indexKeys),
  offset: z.number().int().min(0).optional(),
  limit: z.number().int().min(1).max(Math.max(...searchPageSizes)).optional(),
  sort: z.enum(sorts).optional(),
}).superRefine(validateFacets)
  .refine(({ offset = 0, limit = defaultSearchPageSize }) => offset + limit <= maxResultWindow,
    `Only the first ${maxResultWindow} results can be asked for`);

/** A page of results, how many results are before it, and how many the search has in all */
export type SearchResults = {
  results: DocumentIndexModel[];
  offset: number;
  total: number;
};

const search = createServerFn({ method: 'POST' })
  .validator(SearchRequestSchema)
  .handler(async ({ data }): Promise<SearchResults> => {
    const index: SearchIndexQuery = indices[data.index];

    const offset = data.offset ?? 0;

    const result = await elastic.search({
      index: index.esIndex,
      from: offset,
      size: data.limit ?? defaultSearchPageSize,
      sort: toElasticSort(toSort(data.sort, data.index), data.index),
      // The pages are counted from the number of results, so all of them are counted
      track_total_hits: true,
      highlight: index.highlight,
      _source: index.source,
      // Elasticsearch stops and answers with what it has, rather than letting the user wait
      timeout: searchTimeout,
      query: await getSearchQuery(elastic, index, data.query, { selected: data.facets, expansions: data.queryExpansions }) ?? undefined,
    });
    if (result.timed_out) {
      throw new Error(toTimeoutMessage(data.query));
    }
    failIfNotWhole(result);

    const { hits, total = 0 } = result.hits;
    // What a result is part of, and what it names by an id, such as its types, are shown by their
    // label: looked up once for the page
    const parents = index.partOf ? await findParents(elastic, index.partOf, hits.map((hit) => hit._id!)) : new Map<string, string[]>();
    const labels = await findLabels(elastic, [...hits.flatMap((hit) => index.getLabelledIds?.(hit) ?? []), ...[...parents.values()].flat()]);
    return {
      results: hits.map((hit) => index.toResult(hit, labels, parents.get(hit._id!))),
      offset,
      total: typeof total === 'number' ? total : total.value,
    };
  });

export default search;
