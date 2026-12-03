import { EntityEvidenceSection } from '../EntityEvidenceSection.tsx';
import { findByPath, type LinkedArtNode } from '@globalise/common';
import { ObjectCardBody, ObjectCardPanel, ObjectCardSection } from '@globalise/design';
import { EntityReferencePanel } from '../EntityReferencePanel.tsx';
import { polityDetailGroups } from '../LabeledKey.ts';
import { RecordHierarchy } from '../RecordHierarchy.tsx';
import { PolityRecord } from './PolityRecord.tsx';
import { RulershipRecord } from './RulershipRecord.tsx';

export function PolityCardBody({
  entity,
  focused,
}: {
  entity: LinkedArtNode;
  focused?: string;
}) {
  const rulerships = findByPath(entity, ['was_subject_population_of']);
  const records = polityDetailGroups.flatMap(({ key, label: title }) =>
    findByPath(entity, [key]).map((record) => ({ record, title })),
  );
  return (
    <ObjectCardBody>
      <ObjectCardPanel side="left">
        {!!records.length && (
          <ObjectCardSection title="Polity details" collapsible>
            <div className="person-status-list">
              {records.map(({ record, title }, index) => (
                <PolityRecord
                  key={record.id ?? index}
                  record={record}
                  title={title}
                />
              ))}
            </div>
          </ObjectCardSection>
        )}
        {!!rulerships.length && (
          <ObjectCardSection title="Dynasties and reigns" collapsible>
            <RecordHierarchy
              records={rulerships}
              focused={focused}
              renderRecord={(record, defaultExpanded) => (
                <RulershipRecord
                  record={record}
                  defaultExpanded={defaultExpanded}
                />
              )}
            />
          </ObjectCardSection>
        )}
        <EntityEvidenceSection entity={entity} />
      </ObjectCardPanel>
      <EntityReferencePanel entity={entity} />
    </ObjectCardBody>
  );
}
