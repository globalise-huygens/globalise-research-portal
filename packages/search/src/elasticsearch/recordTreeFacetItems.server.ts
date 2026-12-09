import { z } from 'zod';
import { createServerFn } from '@tanstack/react-start';
import type {
  AggregationsFiltersAggregate, AggregationsFiltersBucket, AggregationsStringTermsAggregate, AggregationsStringTermsBucket,
} from '@elastic/elasticsearch/lib/api/types';
import elastic from './client.server';
import { describeRecords } from './describeValues';
import {
  validateFacets, getSearchQuery, GlobaliseSearchStateSchema, maxFacetValueLength, maxFacetValues,
} from './elastic.server';
import type { FacetItemList } from './facetItems';
import { toRequestBatches } from './requestSize.server';
import { searchTimeout, toTimeoutMessage } from './searchMessages';
import { findFacet, type RecordTreeFacet } from '../fields/facets';
import { itselfQuery, maxLevels } from '../hierarchy/pathQueries';
import { toLastLevel, toParentPath, toTreeLevel } from '../hierarchy/paths';
import { buildRecordTree, listTree, withSelected } from '../hierarchy/recordTree';
import { indexKeys, indices } from '../indices';

const RecordTreeFacetItemsRequestSchema = GlobaliseSearchStateSchema.extend({
  index: z.enum(indexKeys),
  key: z.string(),
  // What the label of a value has to have: the text of the search field above the facets
  text: z.string().max(100).optional(),
  // The selected values of the facet itself. They are in the tree whatever their number of results
  selected: z.array(z.string().max(maxFacetValueLength)).max(maxFacetValues).optional(),
}).superRefine((data, ctx) => {
  validateFacets(data, ctx);
  if (findFacet(data.index, data.key)?.type !== 'recordTree') {
    ctx.addIssue({ code: 'custom', path: ['key'], message: `Unknown tree facet '${data.key}' for index '${data.index}'` });
  }
});

/**
 * The tree of a facet of records in their hierarchy, for a search: the levels that the index has
 * for the results, with the number of results at or below each, and their labels. `data.facets`
 * are the selected values of the other facets of the tab.
 */
const recordTreeFacetItems = createServerFn({ method: 'POST' })
  .validator(RecordTreeFacetItemsRequestSchema)
  .handler(async ({ data }): Promise<FacetItemList> => {
    const index = indices[data.index];
    const facet = findFacet(data.index, data.key) as RecordTreeFacet;
    const selected = data.selected ?? [];
    const search = {
      index: index.esIndex,
      size: 0,
      timeout: searchTimeout,
      query: await getSearchQuery(elastic, index, data.query, { selected: data.facets, expansions: data.queryExpansions }) ?? undefined,
    };
    const stopped = () => new Error(toTimeoutMessage(data.query));

    // The index has every start of a way as a value of the field: the levels, each with what is at or below it
    const found = await elastic.search({ ...search, aggs: { levels: { terms: { field: facet.field, size: maxLevels } } } });
    if (found.timed_out) {
      throw stopped();
    }
    const buckets = (found.aggregations?.levels as AggregationsStringTermsAggregate).buckets as AggregationsStringTermsBucket[];
    const ofSearch = new Map(buckets.map((bucket) => [bucket.key as string, bucket.doc_count]));
    const counted = withSelected(ofSearch, selected);

    // The concepts themselves are the results, and not in the tree: only the levels above them are
    // shown, and such a level has no row for itself
    const shown = facet.ofResults ? toParents(counted.keys()) : [...counted.keys()];
    const ofIndex = shown.filter((path) => ofSearch.has(path)).map(toLastLevel);
    const asked = shown.filter((path) => !ofSearch.has(path)).map(toLastLevel);
    const [own, describe] = await Promise.all([
      facet.ofResults ? undefined : countItself(search, facet.field, ofSearch, selected, stopped),
      describeRecords(elastic, facet.pill, [...new Set(ofIndex)], asked),
    ]);
    return listTree(buildRecordTree(counted, { describe, own, onlyParents: facet.ofResults }), { text: data.text, selected });
  });

// The levels with levels below them, by their ways
const toParents = (paths: Iterable<string>) => [...new Set([...paths].flatMap((path) => toParentPath(path) ?? []))];

// The number of results with a level itself as a value, for the levels with levels below them
// that are one: the others need no row of their own. A ticked row stays without results. A count
// is a query with the way to the level in it: the levels of a large tree are counted in as many
// requests as the search server takes them in (requestSize.server.ts)
async function countItself(
  search: object,
  field: string,
  counted: ReadonlyMap<string, number>,
  selected: readonly string[],
  stopped: () => Error,
): Promise<Map<string, number>> {
  const toCount = (paths: readonly string[]) => ({
    ...search,
    aggs: { itself: { filters: { filters: Object.fromEntries(paths.map((path) => [path, itselfQuery(field, path)])) } } },
  });
  const batches = await toRequestBatches(toParents(counted.keys()), toCount);
  const answers = await Promise.all(batches.map((batch) => elastic.search(toCount(batch))));
  const ticked = selected.map(toTreeLevel).filter(({ itself }) => itself).map(({ path }) => [path, 0] as const);
  return new Map([...ticked, ...answers.flatMap((answer) => {
    if (answer.timed_out) {
      throw stopped();
    }
    const itself = (answer.aggregations?.itself as AggregationsFiltersAggregate).buckets as Record<string, AggregationsFiltersBucket>;
    return Object.entries(itself).flatMap(([path, bucket]) => (bucket.doc_count > 0 ? [[path, bucket.doc_count] as const] : []));
  })]);
}

export default recordTreeFacetItems;
