import {
  getEntityTitle,
  getLinkedArtEntityType,
  type LinkedArtEntityType,
  type LinkedArtNode,
} from '@globalise/common';
import { getConversionTitle } from './conversion/ConversionCardBody.tsx';
import { getOccurrenceTitle } from './occurrence/OccurrenceCardBody.tsx';
import { getOrganisationTitle } from './organisation/OrganisationModel.ts';
import { getPersonTitle } from './PersonCardBody.tsx';
import { getPlaceTitle } from './place/PlaceModel.ts';
import { getPolityTitle } from './polity/PolityModel.ts';
import { getShipTitle } from './ship/ShipModel.ts';

type GetTitle = (entity: LinkedArtNode) => string;

export function getEntityCardTitle(uri: string, entity: LinkedArtNode) {
  const getTitle = titleByType[getLinkedArtEntityType(uri)] ?? getEntityTitle;
  return getTitle(entity);
}

const titleByType: Partial<Record<LinkedArtEntityType, GetTitle>> = {
  person: getPersonTitle,
  ship: getShipTitle,
  place: getPlaceTitle,
  occurrence: getOccurrenceTitle,
  conversion: getConversionTitle,
  organization: getOrganisationTitle,
  polity: getPolityTitle,
};
