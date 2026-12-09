import { findByPath, getEntityIdentifiers, getStatusValues, type LinkedArtNode } from '@globalise/common';
import { ObjectCardBody, ObjectCardDisclosure, ObjectCardPanel, ObjectCardSection } from '@globalise/design';
import { NodeList } from '../NodeList.tsx';
import { getEntityNameRecords, groupRecords, sortPersonNames } from '../PersonStatusModel.ts';
import { EntityReferencePanel } from '../EntityReferencePanel.tsx';
import { StatusValues, PersonStatusGroup } from '../PersonCardBody.tsx';
import { getNotes, SourceList } from '../SourceList.tsx';
import { relationKeys, personStatusGroups, statusKeys } from '../LabeledKey.ts';
import { StatusSection } from '../StatusSection.tsx';
import { getShipTitle, getShipHistory, removeEmptyDuplicateNames } from './ShipModel.ts';
import { ShipNames } from './ShipNames.tsx';
import { ShipEvent } from './ShipEvent.tsx';
import { ShipOwnership } from './ShipOwnership.tsx';
import { ShipVoyageList } from './ShipVoyageList.tsx';
export function ShipCardBody({
  entity,
  focused,
}: {
  entity: LinkedArtNode;
  focused?: string;
}) {
  const title = getShipTitle(entity);
  const records = sortPersonNames(getEntityNameRecords(entity)).sort(
    (left, right) => Number(right.name === title) - Number(left.name === title),
  );
  const names = groupRecords(
    removeEmptyDuplicateNames(records),
    (record) => record.name,
  );
  const events = getShipHistory(entity);
  const voyages = findByPath(entity, ['moved_by']);
  const sources = findByPath(entity, ['referred_to_by']);
  const notes = getNotes(entity);
  const identifiers = getEntityIdentifiers(entity);
  const ownership = findByPath(entity, ['is_ownership_subject_of']);
  const ownershipChanges = findByPath(entity, ['changed_ownership_through']);
  const directClassifications = getStatusValues(entity, ['classified_as']);
  const classificationGroup = personStatusGroups.find(
    ({ type }) => type === 'ClassificatoryStatus',
  );

  return (
    <ObjectCardBody>
      <ObjectCardPanel side="left">
        {(!!names.length || !!events.length) && (
          <ObjectCardSection title="Ship details" collapsible>
            <div className="person-status-list">
              <ShipNames names={names} identifiers={identifiers} />
              {events.map(({ event, fallback }, index) => (
                <ShipEvent
                  key={event.id ?? `history-${index}`}
                  event={event}
                  fallback={fallback}
                  identifiers={identifiers}
                />
              ))}
            </div>
          </ObjectCardSection>
        )}
        {!!notes.length && (
          <ObjectCardSection title="Notes" className="evidence-section" collapsible>
            {notes.map((note) => (
              <p key={note}>{note}</p>
            ))}
          </ObjectCardSection>
        )}
        {!!sources.length && (
          <ObjectCardSection title="Sources" className="evidence-section" collapsible>
            <SourceList
              sources={sources}
              includeInternalLabels
              showNotes
              excludedIdentifiers={identifiers}
            />
          </ObjectCardSection>
        )}
        {!!voyages.length && (
          <ObjectCardSection title="Voyages" collapsible>
            <ShipVoyageList
              voyages={voyages}
              identifiers={identifiers}
              focused={focused}
            />
          </ObjectCardSection>
        )}
        {!!(ownership.length || ownershipChanges.length) && (
          <ObjectCardSection title="Ownership" collapsible>
            <div className="person-status-list">
              {ownership.map((status, index) => (
                <ShipOwnership
                  key={status.id ?? index}
                  status={status}
                  identifiers={identifiers}
                />
              ))}
              {ownershipChanges.map((event, index) => (
                <ShipEvent
                  key={event.id ?? `change-${index}`}
                  event={event}
                  fallback="Ownership change"
                  identifiers={identifiers}
                />
              ))}
            </div>
          </ObjectCardSection>
        )}
        {classificationGroup && (
          <PersonStatusGroup entity={entity} group={classificationGroup}>
            {!!directClassifications.length && (
              <ObjectCardDisclosure
                summary={
                  <span className="person-status-summary-property">
                    <span className="person-status-summary-label">
                      Object type:{' '}
                    </span>
                    <span className="person-status-summary-value">
                      <StatusValues values={directClassifications} />
                    </span>
                  </span>
                }
              />
            )}
          </PersonStatusGroup>
        )}
        {statusKeys
          .filter(
            ({ key }) =>
              key !== 'is_appellative_subject_of' &&
              key !== 'is_ownership_subject_of' &&
              key !== 'is_classificatory_subject_of',
          )
          .map((item) => (
            <StatusSection key={item.key} entity={entity} labeledKey={item} />
          ))}
        {relationKeys
          .filter(
            ({ key }) =>
              key !== 'moved_by' && key !== 'changed_ownership_through',
          )
          .map((item) => (
            <NodeList
              key={item.key}
              title={item.label}
              nodes={findByPath(entity, [item.key])}
            />
          ))}
      </ObjectCardPanel>
      <EntityReferencePanel entity={entity} />
    </ObjectCardBody>
  );
}

