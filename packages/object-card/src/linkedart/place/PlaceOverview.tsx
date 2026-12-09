import { getPlaceTitle } from './PlaceModel.ts';
import type { LinkedArtNode } from '@globalise/common';
import { getEntityNameRecords } from '../PersonStatusModel.ts';

export function PlaceOverview({ entity }: { entity: LinkedArtNode }) {
  const title = getPlaceTitle(entity);
  const recordedNames = getEntityNameRecords(entity).map(({ name }) => name);
  const names = [...new Set(recordedNames)].filter((name) => name !== title);
  if (!names.length) {
    return null;
  }
  return <div className="person-overview">
    <span className="person-overview-fact">
      also: {names.join(', ')}
    </span>
  </div>;
}
