import { z } from 'zod';
import { createServerFn } from '@tanstack/react-start';
import type {
  AggregationsFiltersAggregate, AggregationsFiltersBucket, AggregationsStringTermsAggregate, AggregationsStringTermsBucket,
} from '@elastic/elasticsearch/lib/api/types';
import elastic from './client.server';
import { describeConcepts } from './describeValues';
import {
  validateFacets, getSearchQuery, GlobaliseSearchStateSchema, maxFacetValueLength, maxFacetValues,
} from './elastic.server';
import type { FacetItem } from './facetItems';
import { maxConceptValues, toHeldConcepts, toHeldValues } from './heldConcepts';
import { searchTimeout, toTimeoutMessage } from './searchMessages';
import { type ConceptsFacet, findFacet } from '../fields/facets';
import { getConceptHierarchy } from '../hierarchy/conceptHierarchy.server';
import { buildConceptTree, groupConcepts, toTreeLevel } from '../hierarchy/conceptTree';
import { toThesaurusId } from '../hierarchy/thesaurusRecords';
import { indexKeys, indices } from '../indices';
import { toBatches } from '../utils/toBatches';

// As many values in the filters of one request as keep it far below what the search server takes
// (1 MB): some 0.4 MB. A tree with more is counted in more requests
const maxValuesPerRequest = 4000;

const ConceptFacetItemsRequestSchema = GlobaliseSearchStateSchema.extend({
  index: z.enum(indexKeys),
  key: z.string(),
  // The selected values of the facet itself. They are in the tree whatever their number of results
  selected: z.array(z.string().max(maxFacetValueLength)).max(maxFacetValues).optional(),
}).superRefine((data, ctx) => {
  validateFacets(data, ctx);
  if (findFacet(data.index, data.key)?.type !== 'concepts') {
    ctx.addIssue({ code: 'custom', path: ['key'], message: `Unknown concept facet '${data.key}' for index '${data.index}'` });
  }
});

/**
 * The tree of a facet of concepts for a search: its values under the concepts above them, as the
 * thesaurus has them, with the number of results at or below each level. `data.facets` are the
 * selected values of the other facets of the tab.
 */
const conceptFacetItems = createServerFn({ method: 'POST' })
  .validator(ConceptFacetItemsRequestSchema)
  .handler(async ({ data }): Promise<FacetItem[]> => {
    const index = indices[data.index];
    const facet = findFacet(data.index, data.key) as ConceptsFacet;
    const hierarchy = await getConceptHierarchy();
    const search = {
      index: index.esIndex,
      size: 0,
      timeout: searchTimeout,
      runtime_mappings: index.runtimeMappings,
      query: await getSearchQuery(elastic, index, data.query, { selected: data.facets, expansions: data.queryExpansions }) ?? undefined,
    };

    const stopped = () => new Error(toTimeoutMessage(data.query));

    const found = await elastic.search({ ...search, aggs: { values: { terms: { field: facet.field, size: maxConceptValues } } } });
    if (found.timed_out) {
      throw stopped();
    }
    const buckets = (found.aggregations?.values as AggregationsStringTermsAggregate).buckets as AggregationsStringTermsBucket[];
    // By the concept of a value: a concept that the field holds under both its addresses is one value
    const counted = new Map<string, number>();
    buckets.forEach((bucket) => {
      const id = toThesaurusId(bucket.key as string);
      counted.set(id, (counted.get(id) ?? 0) + bucket.doc_count);
    });
    const held = toHeldConcepts(buckets.map((bucket) => bucket.key as string));

    // A ticked concept stays in the tree when the search has no results for it
    const selected = (data.selected ?? []).map(toTreeLevel).filter(({ id }) => hierarchy.hasConcept(id));
    const values = new Set([...counted.keys(), ...selected.map(({ id }) => id)]);
    const { paths, groups } = groupConcepts(hierarchy, values, facet.fromSchemes);

    // The values at or below each level that the search has results for. With one such value the
    // level has its number; with more, their results are counted together
    const below = new Map([...groups].map(([level, members]) => [level, [...members].filter((member) => counted.has(member))]));
    const together = [...below].filter(([, members]) => members.length > 1);
    const counts = facet.ofResults
      // Every result is one value, so the results of a level are its values
      ? new Map(together.map(([level, members]) => [level, members.length]))
      // By the values as the field holds them: no more than the search found
      : await countTogether(search, facet.field, together.map(([level, members]) => [level, toHeldValues(held, members)]), stopped);
    const count = (id: string) => counts.get(id) ?? counted.get(below.get(id)?.[0] ?? id) ?? 0;

    // The concepts themselves are the results, and not in the tree: only the levels have a label to find
    const shown = facet.ofResults ? [...groups.keys()] : [...new Set(paths.flat())];
    const concepts = await describeConcepts(elastic, shown.filter((id) => !hierarchy.hasScheme(id)));
    const describe = (id: string) => {
      const scheme = hierarchy.schemeLabel(id);
      return scheme ? { label: scheme } : concepts.get(id);
    };
    if (facet.ofResults) {
      return buildConceptTree(paths, { count, describe, onlyGroups: new Set(groups.keys()) });
    }
    // A level that is a value has a row for itself; a ticked one keeps it without results
    const tickedItself = new Set(selected.filter(({ itself }) => itself).map(({ id }) => id));
    const countOwn = (id: string) => (counted.has(id) || tickedItself.has(id) ? counted.get(id) ?? 0 : undefined);
    return buildConceptTree(paths, { count, describe, countOwn });
  });

// The number of results of each level with the values at or below it together, in as many
// requests as keep each small enough for the search server
async function countTogether(
  search: object,
  field: string,
  levels: [level: string, values: string[]][],
  stopped: () => Error,
): Promise<Map<string, number>> {
  const batches = toBatches(levels, ([, values]) => values.length, maxValuesPerRequest);
  const answers = await Promise.all(batches.map((batch) => elastic.search({
    ...search,
    aggs: { levels: { filters: { filters: Object.fromEntries(batch.map(([level, values]) => [level, { terms: { [field]: values } }])) } } },
  })));
  return new Map(answers.flatMap((answer) => {
    if (answer.timed_out) {
      throw stopped();
    }
    const counted = (answer.aggregations?.levels as AggregationsFiltersAggregate).buckets as Record<string, AggregationsFiltersBucket>;
    return Object.entries(counted).map(([level, bucket]) => [level, bucket.doc_count] as const);
  }));
}

export default conceptFacetItems;
