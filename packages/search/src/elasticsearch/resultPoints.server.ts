import { z } from 'zod';
import { createServerFn } from '@tanstack/react-start';
import type { AggregationsStringTermsAggregate, AggregationsStringTermsBucket } from '@elastic/elasticsearch/lib/api/types';
import elastic from './client.server';
import { locateValues } from './describeValues';
import { countParts } from './joinedValues';
import { validateFacets, getSearchQuery, GlobaliseSearchStateSchema } from './elastic.server';
import { searchTimeout, toTimeoutMessage } from './searchMessages';
import { findFacet } from '../fields/facets';
import { tabDefinitions } from '../fields/tabs';
import { maxLevels } from '../hierarchy/pathQueries';
import { toLastLevel } from '../hierarchy/paths';
import { indexKeys, indices } from '../indices';
import { toSettlementPlace } from '../places/settlementPlaces';

/**
 * A place on the globe: the value of the facet that it is, its label, where it is, the address of
 * its record when it has one, and for the settlements of the documents the number of results:
 * the size of its dot
 */
export type ResultPoint = [value: string, label: string, longitude: number, latitude: number, uri?: string, count?: number];

const ResultPointsRequestSchema = GlobaliseSearchStateSchema.extend({
  index: z.enum(indexKeys),
}).superRefine((data, ctx) => {
  validateFacets(data, ctx);
  if (!toGlobeFacet(data.index)) {
    ctx.addIssue({ code: 'custom', path: ['index'], message: `The tab '${data.index}' has no globe` });
  }
});

// The facet of places that the globe of a tab shows and sets: a list of places, or a tree of them
function toGlobeFacet(index: z.infer<typeof ResultPointsRequestSchema>['index']) {
  const facet = findFacet(index, tabDefinitions[index].globe ?? '');
  return facet?.type === 'terms' || facet?.type === 'recordTree' ? facet : undefined;
}

/**
 * The places of the results of a search, for the globe next to them: the values of the place facet
 * of the tab that the results have, with the query and all the filters of the list, as far as
 * they have coordinates. Of a tree every level is a place: a dot is the place with all below it,
 * as its row in the facet is. A place with two ways to it is one dot, with the first of them.
 */
const resultPoints = createServerFn({ method: 'POST' })
  .validator(ResultPointsRequestSchema)
  .handler(async ({ data }): Promise<ResultPoint[]> => {
    const index = indices[data.index];
    const facet = toGlobeFacet(data.index)!;

    const result = await elastic.search({
      index: index.esIndex,
      size: 0,
      timeout: searchTimeout,
      query: await getSearchQuery(elastic, index, data.query, { selected: data.facets, expansions: data.queryExpansions }) ?? undefined,
      aggs: { places: { terms: { field: facet.field, size: maxLevels } } },
    });
    if (result.timed_out) {
      throw new Error(toTimeoutMessage(data.query));
    }

    const buckets = (result.aggregations?.places as AggregationsStringTermsAggregate).buckets as AggregationsStringTermsBucket[];
    if (facet.type === 'terms' && facet.separator !== undefined) {
      return locateSettlements(countParts(buckets.map((bucket) => ({ value: bucket.key as string, count: bucket.doc_count })), facet.separator));
    }
    const valueOf = new Map<string, string>();
    for (const { key } of buckets) {
      const place = toLastLevel(key as string);
      valueOf.set(place, valueOf.get(place) ?? key as string);
    }
    const located = await locateValues(elastic, [...valueOf.keys()]);
    return [...located].map(([place, { label, point, uri }]): ResultPoint => [valueOf.get(place)!, label, ...point, uri]);
  });

// The settlements of the documents, each at its place (places/settlementPlaces.ts), with its
// number of documents. The value of a dot is the name of the settlement: what its filter lists
async function locateSettlements(counted: { value: string; count: number }[]): Promise<ResultPoint[]> {
  const settlements = counted.flatMap(({ value, count }) => {
    const place = toSettlementPlace(value);
    return place ? [{ settlement: value, place, count }] : [];
  });
  const located = await locateValues(elastic, settlements.map(({ place }) => place));
  return settlements.flatMap(({ settlement, place, count }): ResultPoint[] => {
    const found = located.get(place);
    return found ? [[settlement, settlement, ...found.point, found.uri, count]] : [];
  });
}

export default resultPoints;
