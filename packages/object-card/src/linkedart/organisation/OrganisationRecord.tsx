import { findByPath, type LinkedArtNode } from '@globalise/common';
import { ObjectCardProperty, ObjectCardPropertyList } from '@globalise/design';
import { PlaceRecord } from '../place/PlaceRecord.tsx';
import { PlaceValues } from '../place/PlaceValues.tsx';
import { getOrganisationRelationship } from './OrganisationModel.ts';

export function OrganisationRecord({ record, title }: { record: LinkedArtNode; title?: string }) {
  const actors = findByPath(record, ['carried_out_by']);
  return <PlaceRecord record={record} title={title}
    relationship={getOrganisationRelationship(record)} lazy>
    {!!actors.length && <ObjectCardPropertyList className="person-status-details">
      <ObjectCardProperty label="Carried out by" value={<PlaceValues values={actors} />} />
    </ObjectCardPropertyList>}
  </PlaceRecord>;
}
