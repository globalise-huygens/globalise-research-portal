import { findByPath, findTimespan, getContent, getRecordedDates, type LinkedArtNode } from '@globalise/common';
import { ObjectCardDisclosure, ObjectCardProperty, ObjectCardPropertyList } from '@globalise/design';
import { StatusValues } from '../PersonCardBody.tsx';
import { getNotes, SourceList } from '../SourceList.tsx';
import { TimespanValue } from '../TimespanValue.tsx';
import { RecordedDatesValue } from '../RecordedDatesValue.tsx';

export function ShipEvent({
  event,
  fallback,
  identifiers,
}: {
  event: LinkedArtNode;
  fallback: string;
  identifiers: string[];
}) {
  const classifications = findByPath(event, ['classified_as']);
  const places = findByPath(event, ['took_place_at']);
  const transferredFrom = findByPath(event, ['transferred_title_from']);
  const transferredTo = findByPath(event, ['transferred_title_to']);
  const sources = findByPath(event, ['referred_to_by']);
  const notes = getNotes(event);
  const timespan = findTimespan(event);
  const dates = timespan ? null : getRecordedDates(event);
  const content = getContent(event);
  return (
    <ObjectCardDisclosure
      summary={
        <div className="person-status-summary-content">
          <span className="person-status-summary-property">
            <span className="person-status-summary-label">
              <ShipEventLabel event={event} fallback={fallback} />
              {(timespan ?? dates) && ': '}
            </span>
            {timespan && (
              <span className="person-status-summary-value">
                <TimespanValue timespan={timespan} mode="event" />
              </span>
            )}
            {dates && <RecordedDatesValue dates={dates} />}
          </span>
        </div>
      }
    >
      <ObjectCardPropertyList className="person-status-details">
        {!!classifications.length && (
          <ObjectCardProperty
            label="Event type"
            value={<StatusValues values={classifications} />}
          />
        )}
        {content && <ObjectCardProperty label="Description" value={content} />}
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
        {!!places.length && (
          <ObjectCardProperty
            label="Place"
            value={<StatusValues values={places} />}
          />
        )}
        {!!transferredFrom.length && (
          <ObjectCardProperty
            label="From"
            value={<StatusValues values={transferredFrom} />}
          />
        )}
        {!!transferredTo.length && (
          <ObjectCardProperty
            label="To"
            value={<StatusValues values={transferredTo} />}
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

export function ShipEventLabel({
  event,
  fallback,
}: {
  event: LinkedArtNode;
  fallback: string;
}) {
  const classifications = findByPath(event, ['classified_as']);
  return classifications.length ? (
    <StatusValues values={classifications} />
  ) : (
    fallback
  );
}

