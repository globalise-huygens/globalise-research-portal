import { keepPreviousData, queryOptions } from '@tanstack/react-query';
import facetValueLabels from '../elasticsearch/facetValueLabels.server';
import type { IndexKey } from '../indices';
import { askedWithinTimeLimit, withinTimeLimit } from './withinTimeLimit';

/** The labels of the selected values of a facet, by the value */
export default function facetValueLabelsQueryOptions(index: IndexKey, key: string, values: string[]) {
  return queryOptions({
    queryKey: ['facetValueLabels', index, key, values],
    staleTime: 1000 * 60 * 60, // An hour: the label of a value does not change with the search
    // The labels that are shown stay while those of one more value are asked
    placeholderData: keepPreviousData,
    ...askedWithinTimeLimit,
    queryFn: () => withinTimeLimit((signal) => facetValueLabels({ data: { index, key, values }, signal })),
  });
}
