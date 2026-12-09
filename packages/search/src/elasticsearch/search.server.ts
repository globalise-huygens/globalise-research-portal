import { z } from 'zod';
import { createServerFn } from '@tanstack/react-start';
import elastic from './client.server';
import { validateFacets, getSearchQuery, GlobaliseSearchStateSchema } from './elastic.server';

import type { DocumentIndexModel, SearchIndexQuery } from '../indices/indexTypes';
import { indices, indexKeys } from '../indices';

const SearchRequestSchema = GlobaliseSearchStateSchema.extend({
  index: z.enum(indexKeys),
  offset: z.number().min(0).optional(),
  limit: z.number().min(1).optional(),
}).superRefine(validateFacets);

const search = createServerFn({ method: 'POST' })
  .validator(SearchRequestSchema)
  .handler(async ({ data }): Promise<DocumentIndexModel[]> => {
    const index: SearchIndexQuery = indices[data.index];

    const result = await elastic.search({
      index: index.esIndex,
      from: data.offset ?? 0,
      size: data.limit ?? 10,
      highlight: index.highlight,
      _source: index.source,
      query: getSearchQuery(index, data.query, { selected: data.facets }, data.queryExpansions) ?? undefined,
    });

    return result.hits.hits.map((hit) => index.toResult(hit));
  });

export default search;
