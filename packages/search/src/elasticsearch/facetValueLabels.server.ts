import { z } from 'zod';
import { createServerFn } from '@tanstack/react-start';
import elastic from './client.server';
import describeValues, { describeConcepts } from './describeValues';
import { maxFacetValueLength, maxFacetValues } from './elastic.server';
import { getPathLabel } from './labels.server';
import { findFacet } from '../fields/facets';
import { getConceptHierarchy } from '../hierarchy/conceptHierarchy.server';
import { toOwnLabel, toTreeLevel } from '../hierarchy/conceptTree';
import { indexKeys } from '../indices';

const FacetValueLabelsRequestSchema = z.object({
  index: z.enum(indexKeys),
  key: z.string(),
  values: z.array(z.string().max(maxFacetValueLength)).max(maxFacetValues),
}).refine(({ index, key }) => findFacet(index, key) !== undefined, 'Unknown facet');

/**
 * The labels of values of a facet, by the value: for the selected values, which are shown also
 * when the list of the facet is not, or does not have them. A value without a label is not in the answer.
 */
const facetValueLabels = createServerFn({ method: 'POST' })
  .validator(FacetValueLabelsRequestSchema)
  .handler(async ({ data }): Promise<Record<string, string>> => {
    const facet = findFacet(data.index, data.key)!;
    if (facet.type === 'range') {
      return {};
    }
    if (facet.type === 'hierarchy') {
      return Object.fromEntries(data.values.map((value) => [value, getPathLabel(value)]));
    }
    if (facet.type === 'concepts') {
      // A value is the way to a level of the tree: a concept scheme, or a concept. Or to the
      // row of a concept itself, without what is below it
      const hierarchy = await getConceptHierarchy();
      const levels = data.values.map((value) => [value, toTreeLevel(value)] as const);
      const concepts = await describeConcepts(elastic, [], levels.map(([, { id }]) => id).filter((id) => !hierarchy.hasScheme(id)));
      return Object.fromEntries(levels.flatMap(([value, { id, itself }]) => {
        const label = hierarchy.schemeLabel(id) ?? concepts.get(id)?.label;
        return label ? [[value, itself ? toOwnLabel(label) : label]] : [];
      }));
    }
    const describe = await describeValues(elastic, facet, [], data.values);
    return Object.fromEntries(data.values.flatMap((value) => {
      const label = describe(value)?.label;
      return label ? [[value, label]] : [];
    }));
  });

export default facetValueLabels;
