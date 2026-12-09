import type { LinkedArtNode } from '@globalise/common';
import { getOrganisationAlternativeNames } from './OrganisationModel.ts';

export function OrganisationOverview({ entity }: { entity: LinkedArtNode }) {
  const names = getOrganisationAlternativeNames(entity);
  return names.length ? <div className="person-overview">
    <span className="person-overview-fact">also: {names.join(', ')}</span>
  </div> : null;
}
