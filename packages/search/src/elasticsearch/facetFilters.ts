import type { QueryDslQueryContainer } from '@elastic/elasticsearch/lib/api/types';
import type { FacetDefinition } from '../fields/facets';
import { toLastLevel } from '../hierarchy/conceptTree';
import { toThesaurusId } from '../hierarchy/thesaurusRecords';
import { toConceptUris } from '../indices/records/recordUris';
import { overlapsYears } from './yearRange';

/** The selected values of the facets of a tab, by the key of the facet */
export type SelectedFacets = Record<string, string[]>;

/** The years of a selected period, which a range facet holds as `1680:1690` */
export function toYears(value: string | undefined): [from: number, to: number] | undefined {
  const [, from, to] = /^(\d{1,4}):(\d{1,4})$/.exec(value ?? '') ?? [];
  return from === undefined ? undefined : [Number(from), Number(to)];
}

/** A concept or concept scheme with every concept below it, by its id in the thesaurus */
export type WithNarrower = (id: string) => Iterable<string>;

const onlyItself: WithNarrower = (id) => [id];

/**
 * The filters for the selected values of the facets of an index. The values of one facet are
 * alternatives; every facet with a selection has to fit (glob-portal-infomodel#122, section 3.1).
 * A level of a concept tree is also every concept below it: `withNarrower` knows those.
 */
export function toFacetFilters(
  facets: readonly FacetDefinition[],
  selected: SelectedFacets = {},
  withNarrower: WithNarrower = onlyItself,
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
        const concepts = new Set(values.flatMap((value) => [...withNarrower(toThesaurusId(toLastLevel(value)))]));
        return [{ terms: { [facet.field]: [...concepts].flatMap(toConceptUris) } }];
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
