import type { MappingRuntimeFields } from '@elastic/elasticsearch/lib/api/types';
import type { FacetDefinition } from '../fields/facets';

/**
 * The fields of facets that an index has with its records but can't search: they are not in its
 * mapping (`placeCountry`, `organizationClassification`). Elasticsearch reads them from the record
 * at the time of the search, as a field of the search itself. That is fast for the few thousand
 * records of these indexes; when the mapping gets the field, the facet loses `stored`.
 */
export function toRuntimeMappings(facets: readonly FacetDefinition[]): MappingRuntimeFields | undefined {
  const stored = facets.flatMap((facet) => ((facet.type === 'terms' || facet.type === 'concepts') && facet.stored ? [facet.field] : []));
  return stored.length > 0
    ? Object.fromEntries(stored.map((field) => [field, { type: 'keyword' as const, script: { source: readFromRecord, params: { field } } }]))
    : undefined;
}

// Every value of the field in the record, which holds one value as it is and more as a list
const readFromRecord = `
  def value = params._source[params.field];
  if (value instanceof List) {
    for (item in value) { if (item != null && item != '') { emit(item.toString()); } }
  } else if (value != null && value != '') {
    emit(value.toString());
  }
`;
