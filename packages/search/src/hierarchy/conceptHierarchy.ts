import type { ConceptHierarchyFile } from './thesaurusRecords';

// A concept with more ways up than this is shown under the first of them: no concept of the
// thesaurus has that many
const maxPaths = 50;

/**
 * The hierarchy of the thesaurus as the facets ask for it: what is above and below a concept, and
 * the ways from the top down to it. Made from the hierarchy file (hierarchy/build/cli.ts). All ids
 * are those of the thesaurus without their address.
 */
export type ConceptHierarchy = {
  hasConcept: (id: string) => boolean;
  hasScheme: (id: string) => boolean;
  schemeLabel: (id: string) => string | undefined;
  /** The concept and every concept below it; for a scheme, every concept in it and below those */
  withNarrower: (id: string) => ReadonlySet<string>;
  /**
   * The ways from the top down to a concept, each from broad to narrow and ending with the
   * concept. A concept with two broader concepts has two. `fromSchemes`: each way starts with
   * the concept scheme that its top concept is the top of.
   */
  pathsTo: (id: string, fromSchemes?: boolean) => string[][];
};

export function createConceptHierarchy({ concepts, schemes }: ConceptHierarchyFile): ConceptHierarchy {
  const narrower = new Map<string, string[]>();
  const inScheme = new Map<string, string[]>();
  const topOf = new Map<string, string[]>();
  for (const [id, { broader, schemes: ofConcept }] of Object.entries(concepts)) {
    broader.forEach((above) => narrower.set(above, [...(narrower.get(above) ?? []), id]));
    ofConcept.forEach((scheme) => inScheme.set(scheme, [...(inScheme.get(scheme) ?? []), id]));
  }
  for (const [scheme, { top }] of Object.entries(schemes)) {
    top.forEach((concept) => topOf.set(concept, [...(topOf.get(concept) ?? []), scheme]));
  }

  const kept = new Map<string, ReadonlySet<string>>();
  function withNarrower(id: string): ReadonlySet<string> {
    const known = kept.get(id);
    if (known) {
      return known;
    }
    // An id that the thesaurus does not know is only itself, and is not kept: a request can ask for any text
    if (!Object.hasOwn(schemes, id) && !Object.hasOwn(concepts, id)) {
      return new Set([id]);
    }
    const found = new Set<string>(Object.hasOwn(schemes, id) ? [...(inScheme.get(id) ?? []), ...schemes[id].top] : [id]);
    // Every concept once, so a concept that is below itself by mistake does not go round
    for (const concept of found) {
      narrower.get(concept)?.forEach((below) => found.add(below));
    }
    kept.set(id, found);
    return found;
  }

  // The ways down to a concept from a concept without a broader one; `below` are the concepts on
  // the way already
  function waysTo(id: string, below: readonly string[] = []): string[][] {
    const above = (concepts[id]?.broader ?? []).filter((broader) => broader !== id && !below.includes(broader));
    if (above.length === 0) {
      return [[id]];
    }
    return above.flatMap((broader) => waysTo(broader, [...below, id]).map((way) => [...way, id])).slice(0, maxPaths);
  }

  // A way with its scheme in front. Its top concept is the top of a scheme, and so can a concept
  // further down be: that part of the way then also starts at that scheme
  function fromSchemes(way: string[]): string[][] {
    const started = way.flatMap((concept, at) => (topOf.get(concept) ?? []).map((scheme) => [scheme, ...way.slice(at)]));
    // A top that is the top of no scheme stands under the first scheme that it is in
    const [fallback] = concepts[way[0]]?.schemes ?? [];
    return started.length > 0 || !fallback ? started : [[fallback, ...way]];
  }

  return {
    hasConcept: (id) => Object.hasOwn(concepts, id),
    hasScheme: (id) => Object.hasOwn(schemes, id),
    schemeLabel: (id) => (Object.hasOwn(schemes, id) ? schemes[id].label : undefined),
    withNarrower,
    pathsTo(id, withSchemes = false) {
      if (!Object.hasOwn(concepts, id)) {
        return [];
      }
      const ways = waysTo(id);
      if (!withSchemes) {
        return ways;
      }
      const unique = new Map(ways.flatMap(fromSchemes).map((way) => [way.join('|'), way]));
      return [...unique.values()].slice(0, maxPaths);
    },
  };
}
