import { z } from 'zod';
import { createServerFn } from '@tanstack/react-start';
import elastic from './client.server';
import describeValues, { describeConcepts, describeRecords } from './describeValues';
import { maxFacetValueLength, maxFacetValues } from './elastic.server';
import { getPathLabel } from './labels.server';
import { findFacet } from '../fields/facets';
import { toLastLevel, toOwnLabel, toTreeLevel } from '../hierarchy/paths';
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
      // A concept by the label of its record, as the tree of the facet has it
      const concepts = facet.ofConcepts ? await describeConcepts(elastic, [], data.values) : undefined;
      return Object.fromEntries(data.values.map((value) => [value, concepts?.get(value)?.label ?? getPathLabel(value)]));
    }
    if (facet.type === 'recordTree') {
      // A value is the way to a level of the tree, or to the row of a level itself, without what
      // is below it: both are shown by the record at the end of the way
      const levels = data.values.map((value) => [value, toTreeLevel(value)] as const);
      const describe = await describeRecords(elastic, undefined, [], levels.map(([, { path }]) => toLastLevel(path)));
      return Object.fromEntries(levels.flatMap(([value, { path, itself }]) => {
        const label = describe(toLastLevel(path))?.label;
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
