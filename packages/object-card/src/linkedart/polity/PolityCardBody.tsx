import { findByPath, type LinkedArtNode } from '@globalise/common';
import { ObjectCardBody, ObjectCardDisclosure, ObjectCardPanel, ObjectCardProperty, ObjectCardPropertyList, ObjectCardSection } from '@globalise/design';
import { EntityReferencePanel } from '../EntityReferencePanel.tsx';
import { polityDetailGroups } from '../LabeledKey.ts';
import { RecordHierarchy } from '../RecordHierarchy.tsx';
import { SourceList } from '../SourceList.tsx';
import { getPlaceEvidence } from '../place/PlaceEvidence.ts';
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
  const { sources, notes } = getPlaceEvidence(entity);
  const hasEvidence = notes.length > 0 || sources.length > 0;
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
        {hasEvidence && (
          <ObjectCardSection title="Further information" collapsible>
            <div className="person-status-list">
              {!!notes.length && (
                <ObjectCardDisclosure lazy summary="Notes">
                  <ObjectCardPropertyList className="person-status-details">
                    <ObjectCardProperty
                      label="Notes"
                      value={notes.join('; ')}
                    />
                  </ObjectCardPropertyList>
                </ObjectCardDisclosure>
              )}
              {!!sources.length && (
                <ObjectCardDisclosure lazy summary="Sources">
                  <ObjectCardPropertyList className="person-status-details">
                    <ObjectCardProperty
                      label="Sources"
                      value={
                        <SourceList
                          sources={sources}
                          includeInternalLabels
                          showNotes
                        />
                      }
                    />
                  </ObjectCardPropertyList>
                </ObjectCardDisclosure>
              )}
            </div>
          </ObjectCardSection>
        )}
      </ObjectCardPanel>
      <EntityReferencePanel entity={entity} />
    </ObjectCardBody>
  );
}
