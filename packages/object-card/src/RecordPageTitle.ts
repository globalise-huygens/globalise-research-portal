import {
  getLinkedArtEntityType,
  isLinkedArtNode,
  type LinkedArtEntityType,
} from '@globalise/common';
import { matchUri } from '@globalise/common/uri';
import { toPageTitle } from '@globalise/router';
import { getEntityCardTitle } from './linkedart/EntityCardTitle.ts';
import { getConceptLabel, isSkosConcept } from './skos/SkosModel.ts';

export function getRecordPageTitle(uri: string, record?: unknown): string {
  const typeLabel = typeLabels[getLinkedArtEntityType(uri)];
  return toPageTitle(getRecordName(uri, record), typeLabel);
}

function getRecordName(uri: string, record: unknown): string | undefined {
  if (isSkosConcept(record)) {
    return getConceptLabel(record);
  }
  if (isLinkedArtNode(record)) {
    return getEntityCardTitle(uri, record);
  }
  return matchUri('objectCard', uri)?.id;
}

const typeLabels: Record<LinkedArtEntityType, string | undefined> = {
  person: 'Person',
  place: 'Place',
  organization: 'Organisation',
  polity: 'Polity',
  rulership: 'Rulership',
  ship: 'Ship',
  voyage: 'Voyage',
  conversion: 'Conversion',
  occurrence: 'Occurrence',
  concept: 'Thesaurus',
  conceptscheme: 'Concept',
  collection: 'Concept',
  unknown: undefined,
};
