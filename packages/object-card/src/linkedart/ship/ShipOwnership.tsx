import { findByPath, findTimespan, getRecordedDates, getStatusValues, type LinkedArtNode } from '@globalise/common';
import { ObjectCardDisclosure, ObjectCardProperty, ObjectCardPropertyList } from '@globalise/design';
import { StatusValues } from '../PersonCardBody.tsx';
import { getNotes, SourceList } from '../SourceList.tsx';
import { TimespanValue } from '../TimespanValue.tsx';
import { RecordedDatesValue } from '../RecordedDatesValue.tsx';

export function ShipOwnership({
  status,
  identifiers,
}: {
  status: LinkedArtNode;
  identifiers: string[];
}) {
  const owners = getStatusValues(status, ['ascribes_owner']);
  const places = findByPath(status, ['has_geographic_scope']);
  const timespan = findTimespan(status);
  const dates = timespan ? null : getRecordedDates(status);
  const sources = findByPath(status, ['referred_to_by']);
  const notes = getNotes(status);
  return (
    <ObjectCardDisclosure
      summary={
        <div className="person-status-summary-content">
          {timespan && (
            <span className="person-status-summary-date">
              <TimespanValue timespan={timespan} mode="summary" />
            </span>
          )}
          {dates && <RecordedDatesValue dates={dates} />}
          <span className="person-status-summary-property">
            <span className="person-status-summary-label">
              {owners.length ? 'Owner: ' : 'Ownership record'}
            </span>
            {!!owners.length && (
              <span className="person-status-summary-value">
                <StatusValues values={owners} />
              </span>
            )}
          </span>
        </div>
      }
    >
      <ObjectCardPropertyList className="person-status-details">
        {!!places.length && (
          <ObjectCardProperty
            label="Geographic scope"
            value={<StatusValues values={places} />}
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
        {!!notes.length && (
          <ObjectCardProperty label="Notes" value={notes.join('; ')} />
        )}
        {!!sources.length && (
          <ObjectCardProperty
            label="Sources"
            value={
              <SourceList
                sources={sources}
                includeInternalLabels
                showNotes
                excludedIdentifiers={identifiers}
              />
            }
          />
        )}
      </ObjectCardPropertyList>
    </ObjectCardDisclosure>
  );
}

