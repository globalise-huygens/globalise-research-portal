import type { QueryDslQueryContainer } from '@elastic/elasticsearch/lib/api/types';
import type { ConceptsFacet, FacetDefinition } from '../fields/facets';
import { toTreeLevel, type TreeLevel } from '../hierarchy/conceptTree';
import { toConceptUris } from '../indices/records/recordUris';
import { overlapsYears } from './yearRange';

/** The selected values of the facets of a tab, by the key of the facet */
export type SelectedFacets = Record<string, string[]>;

/** The years of a selected period, which a range facet holds as `1680:1690` */
export function toYears(value: string | undefined): [from: number, to: number] | undefined {
  const [, from, to] = /^(\d{1,4}):(\d{1,4})$/.exec(value ?? '') ?? [];
  return from === undefined ? undefined : [Number(from), Number(to)];
}

/**
 * The values of the field of a facet that a level of its tree stands for: the concept, and unless
 * it is the level itself every concept below it, as the field holds them
 */
export type ToConceptValues = (facet: ConceptsFacet, level: TreeLevel) => Iterable<string>;

// Without the hierarchy and the index: the concept itself, under either address
const onlyItself: ToConceptValues = (_facet, { id }) => toConceptUris(id);

/**
 * The filters for the selected values of the facets of an index. The values of one facet are
 * alternatives; every facet with a selection has to fit (glob-portal-infomodel#122, section 3.1).
 * A level of a concept tree is also every concept below it: `toConceptValues` knows those.
 */
export function toFacetFilters(
  facets: readonly FacetDefinition[],
  selected: SelectedFacets = {},
  toConceptValues: ToConceptValues = onlyItself,
): QueryDslQueryContainer[] {
  return facets.flatMap((facet): QueryDslQueryContainer[] => {
    const values = selected[facet.key] ?? [];
    if (values.length === 0) {
      return [];
    }
    switch (facet.type) {
      case 'range': {
        const years = toYears(values[0]);
        return years ? [overlapsYears(facet.start, facet.end, ...years, { orOneDate: facet.orOneDate })] : [];
      }
      case 'hierarchy':
        return [{ terms: { [facet.tree]: values } }];
      case 'terms':
        return [{ terms: { [facet.field]: values } }];
      case 'concepts': {
        // A value is the way to a level; the level is at its end
        const concepts = new Set(values.flatMap((value) => [...toConceptValues(facet, toTreeLevel(value))]));
        return [{ terms: { [facet.field]: [...concepts] } }];
      }
    }
  });
}

/** The selected values without those of one facet: what the values of that facet are counted with */
export function withoutFacet(selected: SelectedFacets | undefined, key: string): SelectedFacets | undefined {
  if (!selected) {
    return undefined;
  }
  const { [key]: _own, ...others } = selected;
  return others;
}
