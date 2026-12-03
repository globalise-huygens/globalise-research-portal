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
import { searchTimeout, toTimeoutMessage } from './searchMessages';
import { type ConceptsFacet, findFacet } from '../fields/facets';
import { getConceptHierarchy } from '../hierarchy/conceptHierarchy.server';
import { buildConceptTree, groupConcepts, toLastLevel } from '../hierarchy/conceptTree';
import { toThesaurusId } from '../hierarchy/thesaurusRecords';
import { indexKeys, indices } from '../indices';
import { toConceptUris } from '../indices/records/recordUris';

// Every value of a facet is counted: the largest facet, the concepts themselves, has 9,336
const maxValues = 50000;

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

    const values = await elastic.search({ ...search, aggs: { values: { terms: { field: facet.field, size: maxValues } } } });
    if (values.timed_out) {
      throw new Error(toTimeoutMessage(data.query));
    }
    const buckets = (values.aggregations?.values as AggregationsStringTermsAggregate).buckets as AggregationsStringTermsBucket[];
    const counted = new Map(buckets.map((bucket) => [toThesaurusId(bucket.key as string), bucket.doc_count]));

    // A ticked level stays in the tree when the search has no results for it
    const selected = (data.selected ?? []).map((path) => toThesaurusId(toLastLevel(path))).filter((id) => hierarchy.hasConcept(id));
    const { paths, groups } = groupConcepts(hierarchy, new Set([...counted.keys(), ...selected]), facet.fromSchemes);

    // The values at or below each level that the search has results for. With one such value the
    // level has its number; with more, their results are counted together
    const below = new Map([...groups].map(([level, members]) => [level, [...members].filter((member) => counted.has(member))]));
    const together = [...below].filter(([, members]) => members.length > 1);
    const counts = new Map<string, number>();
    if (facet.ofResults) {
      // Every result is one value, so the results of a level are its values
      together.forEach(([level, members]) => counts.set(level, members.length));
    } else if (together.length > 0) {
      const filters = Object.fromEntries(together.map(([level, members]) =>
        [level, { terms: { [facet.field]: members.flatMap(toConceptUris) } }]));
      const levels = await elastic.search({ ...search, aggs: { levels: { filters: { filters } } } });
      if (levels.timed_out) {
        throw new Error(toTimeoutMessage(data.query));
      }
      const found = (levels.aggregations?.levels as AggregationsFiltersAggregate).buckets as Record<string, AggregationsFiltersBucket>;
      together.forEach(([level]) => counts.set(level, found[level].doc_count));
    }
    const count = (id: string) => counts.get(id) ?? counted.get(below.get(id)?.[0] ?? id) ?? 0;

    const concepts = await describeConcepts(elastic, [...new Set(paths.flat())].filter((id) => !hierarchy.hasScheme(id)));
    const describe = (id: string) => {
      const scheme = hierarchy.schemeLabel(id);
      return scheme ? { label: scheme } : concepts.get(id);
    };
    return buildConceptTree(paths, { count, describe, onlyGroups: facet.ofResults ? new Set(groups.keys()) : undefined });
  });

export default conceptFacetItems;
