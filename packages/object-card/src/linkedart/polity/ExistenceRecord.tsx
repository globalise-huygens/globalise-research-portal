import { findTimespan, getRecordedDates, type LinkedArtNode } from '@globalise/common';
import { ObjectCardDisclosure, ObjectCardProperty, ObjectCardPropertyList } from '@globalise/design';
import { RecordedDatesValue } from '../RecordedDatesValue.tsx';
import { SourceList } from '../SourceList.tsx';
import { formatDateRange } from '../TimespanFormat.ts';
import { TimespanValue } from '../TimespanValue.tsx';
import { getPlaceEvidence } from '../place/PlaceEvidence.ts';

export function ExistenceRecord({
  record,
  title,
  notes,
  sources,
}: {
  record: LinkedArtNode;
  title: string;
  notes: string[];
  sources: LinkedArtNode[];
}) {
  const timespan = findTimespan(record);
  const dates = timespan ? null : getRecordedDates(record);
  const evidence = getPlaceEvidence(record);
  const periodNotes = [...new Set([...notes, ...evidence.notes])];
  const periodSources = [...new Map([...sources, ...evidence.sources]
    .map((source) => [JSON.stringify(source), source])).values()];
  const start =
    timespan &&
    formatDateRange(timespan.beginOfTheBegin, timespan.endOfTheBegin, false);
  let end = 'No latest end recorded';
  if (timespan?.endOfTheEnd) {
    end =
      formatDateRange(timespan.beginOfTheEnd, timespan.endOfTheEnd, false) ??
      end;
  }
  return (
    <ObjectCardDisclosure
      lazy
      summary={
        <span className="person-status-summary-content">
          <span className="person-status-summary-value">{title}</span>
          {start && (
            <span className="person-status-summary-date">Start: {start}</span>
          )}
          {timespan && (
            <span className="person-status-summary-date">End: {end}</span>
          )}
          {dates && <RecordedDatesValue dates={dates} />}
        </span>
      }
    >
      <ObjectCardPropertyList className="person-status-details">
        {timespan && (
          <ObjectCardProperty
            label="Recorded date bounds"
            value={<TimespanValue timespan={timespan} mode="boundaries" />}
          />
        )}
        {dates && (
          <ObjectCardProperty
            label="Recorded dates"
            value={<RecordedDatesValue dates={dates} />}
          />
        )}
        {!!periodNotes.length && (
          <ObjectCardProperty label="Period notes" value={periodNotes.join('; ')} />
        )}
        {!!periodSources.length && (
          <ObjectCardProperty
            label="Period sources"
            value={<SourceList sources={periodSources} showNotes />}
          />
        )}
      </ObjectCardPropertyList>
    </ObjectCardDisclosure>
  );
}
