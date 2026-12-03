import { findByPath, type LinkedArtNode } from '@globalise/common';
import { ObjectCardProperty, ObjectCardPropertyList } from '@globalise/design';
import { PlaceRecord } from '../place/PlaceRecord.tsx';
import { PlaceValues } from '../place/PlaceValues.tsx';
import {
  getOrganisationLinkedRecords,
  getOrganisationRelationship,
} from './OrganisationModel.ts';
import { RelationLink } from '../RelationLink.tsx';
import { SummaryProperty } from '../place/SummaryProperty.tsx';

export function OrganisationRecord({ record, title }: { record: LinkedArtNode; title?: string }) {
  const actors = findByPath(record, ['carried_out_by']);
  const linkedRecords = getOrganisationLinkedRecords(record);
  const linkedSummary = linkedRecords.length > 0 ? (
    <span className="person-status-values stacked">
      {linkedRecords.map(({ node, source }, index) => (
        <SummaryProperty key={node.id ?? index} label={source} separator=" · ">
          <RelationLink node={node} resolveExternal={false}/>
        </SummaryProperty>
      ))}
    </span>
  ) : undefined;
  return <PlaceRecord record={record} title={title}
    relationship={getOrganisationRelationship(record)} summary={linkedSummary} lazy>
    {!!actors.length && <ObjectCardPropertyList className="person-status-details">
      <ObjectCardProperty label="Carried out by" value={<PlaceValues values={actors} />} />
    </ObjectCardPropertyList>}
  </PlaceRecord>;
}
