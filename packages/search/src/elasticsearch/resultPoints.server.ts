import { z } from 'zod';
import { createServerFn } from '@tanstack/react-start';
import elastic from './client.server';
import { validateFacets, getSearchQuery, GlobaliseSearchStateSchema } from './elastic.server';
import { maxResultWindow } from './resultWindow';
import { searchTimeout, toTimeoutMessage } from './searchMessages';
import { tabDefinitions } from '../fields/tabs';
import { indexKeys, indices } from '../indices';
import { toPreferredLabel, type NamedRecord } from '../indices/records/preferredLabel';

/** A result on the globe: its id in the index, its label, and where it is */
export type ResultPoint = [id: string, label: string, longitude: number, latitude: number];

export type ResultPoints = {
  points: ResultPoint[];
  // How many results of the search have coordinates: more than `points` when there are too many to show
  total: number;
};

type Located = NamedRecord & Record<string, unknown>;

const ResultPointsRequestSchema = GlobaliseSearchStateSchema.extend({
  index: z.enum(indexKeys),
}).superRefine((data, ctx) => {
  validateFacets(data, ctx);
  if (!tabDefinitions[data.index].coordinates) {
    ctx.addIssue({ code: 'custom', path: ['index'], message: `The results of '${data.index}' have no coordinates` });
  }
});

/**
 * Where the results of a search are, for the globe next to them: every result that has
 * coordinates, with the query and the filters of the list. As many as Elasticsearch gives at
 * once, which is more than the places that there are.
 */
const resultPoints = createServerFn({ method: 'POST' })
  .validator(ResultPointsRequestSchema)
  .handler(async ({ data }): Promise<ResultPoints> => {
    const index = indices[data.index];
    const coordinates = tabDefinitions[data.index].coordinates!;
    const query = await getSearchQuery(elastic, index, data.query, { selected: data.facets, expansions: data.queryExpansions });

    const result = await elastic.search<Located>({
      index: index.esIndex,
      size: maxResultWindow,
      track_total_hits: true,
      timeout: searchTimeout,
      runtime_mappings: index.runtimeMappings,
      _source: ['label', 'title', coordinates],
      query: { bool: { must: query ? [query] : [], filter: [{ exists: { field: coordinates } }] } },
    });
    if (result.timed_out) {
      throw new Error(toTimeoutMessage(data.query));
    }

    const { hits, total = 0 } = result.hits;
    return {
      points: hits.flatMap((hit): ResultPoint[] => {
        const { lon, lat } = (hit._source?.[coordinates] ?? {}) as { lon?: number; lat?: number };
        const label = toPreferredLabel(hit._source ?? {});
        return typeof lon === 'number' && typeof lat === 'number' && label ? [[hit._id!, label, lon, lat]] : [];
      }),
      total: typeof total === 'number' ? total : total.value,
    };
  });

export default resultPoints;
