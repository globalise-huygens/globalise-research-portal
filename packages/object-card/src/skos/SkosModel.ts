import { getValue, type LanguageValue, type LinkedArtNode } from '@globalise/common';

export type SkosValue = LanguageValue;

export type SkosConcept = {
  id: string;
  type: string | string[];
  _label?: string;
  prefLabel?: SkosValue[];
  altLabel?: SkosValue[];
  definition?: SkosValue[];
  references?: SkosValue | SkosValue[];
  hiddenLabel?: SkosValue[];
  source?: SkosValue | SkosValue[];
  notation?: string | string[];

  /**
   * Relations:
   */
  broader?: SkosConcept[];
  narrower?: SkosConcept[];
  related?: SkosConcept[];
  hasTopConcept?: SkosConcept[];
  inScheme?: SkosConcept[];
  topConceptOf?: SkosConcept[];
  present_at?: LinkedArtNode[];

  /**
   * External relations:
   */
  closeMatch?: SkosMatch[];
  narrowMatch?: SkosMatch[];
  exactMatch?: SkosMatch[];
};

export type SkosMatch = SkosConcept | string;

export function getConceptLabel(concept: SkosConcept): string {
  const preferredLabel = getValue(concept.prefLabel);
  return preferredLabel ? preferredLabel : concept._label ?? '';
}

export function isSkosConcept(value: unknown): value is SkosConcept {
  if (!value || typeof value !== 'object') {
    return false;
  }
  if ('prefLabel' in value) {
    return true;
  }
  return 'type' in value
    && typeof value.type === 'string'
    && value.type.startsWith('skos:');
}

export function matchUri(match: SkosMatch): string {
  if (typeof match === 'string') {
    return match;
  }
  return match.id;
}

export function matchLabel(match: SkosMatch): string {
  if (typeof match === 'string') {
    return getExternalSourceLabel(match);
  }
  return match.prefLabel?.[0]['@value']
    ?? match._label
    ?? match.id;
}

export function getExternalSourceLabel(uri: string): string {
  try {
    const url = new URL(uri);
    const hostname = url.hostname.replace(/^www\./, '');
    if (hostname === 'vocab.getty.edu') {
      return 'Getty AAT';
    }
    if (hostname === 'wikidata.org') {
      return 'Wikidata';
    }
    if (hostname === 'w3id.org') {
      return url.pathname.split('/').filter(Boolean).pop() ?? hostname;
    }
    if (hostname === 'w3.org') {
      return url.hash.replace(/^#/, '') || hostname;
    }
    return hostname;
  } catch {
    return uri;
  }
}
