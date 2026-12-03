import type { LinkedArtNode } from '@globalise/common';
import {
  ObjectCardBody, ObjectCardDisclosure, ObjectCardPanel, ObjectCardSection,
} from '@globalise/design';
import { EntityEvidenceSection } from '../EntityEvidenceSection.tsx';
import { EntityReferencePanel } from '../EntityReferencePanel.tsx';
import { PlaceValues } from '../place/PlaceValues.tsx';
import { SummaryProperty } from '../place/SummaryProperty.tsx';
import { getOrganisationSections } from './OrganisationModel.ts';
import { OrganisationRecord } from './OrganisationRecord.tsx';

export function OrganisationCardBody({ entity }: { entity: LinkedArtNode }) {
  const sections = getOrganisationSections(entity);
  return <ObjectCardBody>
    <ObjectCardPanel side="left">
      {sections.map(({ title, records, properties }) => <ObjectCardSection key={title} title={title} collapsible>
        <div className="person-status-list">
          {properties.map(({ label, values }) => <ObjectCardDisclosure key={label} summary={
            <SummaryProperty label={label}><PlaceValues values={values} /></SummaryProperty>
          } />)}
          {records.map(({ record, title }, index) => <OrganisationRecord
            key={record.id ?? index} record={record} title={title} />)}
        </div>
      </ObjectCardSection>)}
      <EntityEvidenceSection entity={entity} />
    </ObjectCardPanel>
    <EntityReferencePanel entity={entity} />
  </ObjectCardBody>;
}
