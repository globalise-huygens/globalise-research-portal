import { findByPath, findTimespan, getJsonUrl, getRecordedDates, getStatusValues, type LinkedArtNode } from '@globalise/common';
import { ObjectCardDisclosure, ObjectCardProperty, ObjectCardPropertyList } from '@globalise/design';
import { CardCopyAction } from '../../CardCopyAction.tsx';
import { CardOpenAction } from '../../CardOpenAction.tsx';
import { RecordedDatesValue } from '../RecordedDatesValue.tsx';
import { RelationValue } from '../RelationLink.tsx';
import { SourceList } from '../SourceList.tsx';
import { TimespanValue } from '../TimespanValue.tsx';
import { getPlaceEvidence } from '../place/PlaceEvidence.ts';
import { PlaceRecord } from '../place/PlaceRecord.tsx';
import { PlaceValues } from '../place/PlaceValues.tsx';

export function RulershipRecord({
  record,
  defaultExpanded,
}: {
  record: LinkedArtNode;
  defaultExpanded: boolean;
}) {
  const timespan = findTimespan(record);
  const dates = timespan ? null : getRecordedDates(record);
  const rulers = findByPath(record, ['had_sovereign']);
  const { sources, notes } = getPlaceEvidence(record);
  const statuses = findByPath(record, ['is_successor_status_subject_of']);
  const classifications = getStatusValues(record, ['classified_as']);
  return (
    <ObjectCardDisclosure
      defaultExpanded={defaultExpanded}
      lazy
      summary={
        <span className="person-status-summary-content">
          <span className="person-status-summary-value">
            <RelationValue node={record} />
          </span>
          {timespan && (
            <span className="person-status-summary-date">
              <TimespanValue timespan={timespan} mode="event" />
            </span>
          )}
          {dates && <RecordedDatesValue dates={dates} />}
        </span>
      }
    >
      <ObjectCardPropertyList className="person-status-details">
        {!!rulers.length && (
          <ObjectCardProperty
            label="Ruler"
            value={<PlaceValues values={rulers} />}
          />
        )}
        {!!classifications.length && (
          <ObjectCardProperty
            label="Classification"
            value={<PlaceValues values={classifications} />}
          />
        )}
        {timespan && (
          <ObjectCardProperty
            label="Date bounds"
            value={<TimespanValue timespan={timespan} mode="boundaries" />}
          />
        )}
        {dates && (
          <ObjectCardProperty
            label="Dates"
            value={<RecordedDatesValue dates={dates} />}
          />
        )}
        {record.id && (
          <ObjectCardProperty
            label="Rulership URI"
            value={
              <span className="record-identifier">
                {record.id}
                <CardCopyAction uri={record.id} label="Copy rulership URI" />
                <CardOpenAction
                  url={getJsonUrl(record.id)}
                  label="Open rulership JSON-LD"
                />
              </span>
            }
          />
        )}
        {!!notes.length && (
          <ObjectCardProperty label="Notes" value={notes.join('; ')} />
        )}
        {!!sources.length && (
          <ObjectCardProperty
            label="Sources"
            value={
              <SourceList sources={sources} includeInternalLabels showNotes />
            }
          />
        )}
      </ObjectCardPropertyList>
      {statuses.map((status, index) => (
        <PlaceRecord
          key={status.id ?? index}
          record={status}
          title="Succession"
        />
      ))}
    </ObjectCardDisclosure>
  );
}
