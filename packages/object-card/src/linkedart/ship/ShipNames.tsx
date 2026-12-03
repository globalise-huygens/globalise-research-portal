import { findByPath, findTimespan, getContent, getRecordedDates } from '@globalise/common';
import { ObjectCardDisclosure, ObjectCardProperty, ObjectCardPropertyList } from '@globalise/design';
import { getEntityNameRecords } from '../PersonStatusModel.ts';
import { StatusValues } from '../PersonCardBody.tsx';
import { getNotes, isVisibleSource, SourceList } from '../SourceList.tsx';
import { TimespanValue } from '../TimespanValue.tsx';
import { RecordedDatesValue } from '../RecordedDatesValue.tsx';
import { formatTimespanSummary } from '../TimespanFormat.ts';
import { getShipNameLabel } from './ShipModel.ts';
type NameRecord = ReturnType<typeof getEntityNameRecords>[number];

export function ShipNames({ names, identifiers }: {
  names: { key: string; records: NameRecord[] }[];
  identifiers: string[];
}) {
  return <>
    {names.map(({ key, records }) => (
      <ObjectCardDisclosure
        key={key}
        summary={
          <span className="person-status-summary-content">
            {[
              ...new Set(
                records.flatMap(({ status }) => {
                  const timespan = findTimespan(status);
                  return timespan
                    ? formatTimespanSummary(timespan)
                    : [];
                }),
              ),
            ].map((date) => (
              <span key={date} className="person-status-summary-date">
                {date}
              </span>
            ))}
            {records.map(({ key: recordKey, status }) => {
              const dates = findTimespan(status)
                ? null
                : getRecordedDates(status);
              return (
                dates && (
                  <RecordedDatesValue key={recordKey} dates={dates} />
                )
              );
            })}
            <span className="person-status-summary-property">
              <span className="person-status-summary-label">
                {getShipNameLabel(
                  records[0].name,
                  records.map(({ status }) => status),
                )}
                :{' '}
              </span>
              <span className="person-status-summary-value person-name-value">
                {records[0].name}
              </span>
              {records.length > 1 && (
                <span className="person-status-count">
                  {records.length} records
                </span>
              )}
            </span>
          </span>
        }
      >
        {records.map(({ key: recordKey, status }, index) => {
          const sources = findByPath(status, ['referred_to_by']);
          const timespan = findTimespan(status);
          const dates = timespan ? null : getRecordedDates(status);
          const hasSources = sources.some((source) =>
            isVisibleSource(source, true, true, identifiers),
          );
          const notes = getNotes(status);
          const classifications = findByPath(status, [
            'ascribes_appellation',
          ])
            .filter((name) => getContent(name) === records[0].name)
            .flatMap((name) => findByPath(name, ['classified_as']));
          return (
            <div key={recordKey} className="person-status-record">
              {records.length > 1 && (
                <div className="person-status-label">
                  Record {index + 1}
                </div>
              )}
              {timespan ||
          dates ||
          hasSources ||
          classifications.length ||
          notes.length ? (
                  <ObjectCardPropertyList className="person-status-details">
                    {!!classifications.length && (
                      <ObjectCardProperty
                        label="Classification"
                        value={
                          <StatusValues values={classifications} />
                        }
                      />
                    )}
                    {timespan && (
                      <ObjectCardProperty
                        label="Date bounds"
                        value={
                          <TimespanValue
                            timespan={timespan}
                            mode="boundaries"
                          />
                        }
                      />
                    )}
                    {dates && (
                      <ObjectCardProperty
                        label="Dates"
                        value={<RecordedDatesValue dates={dates} />}
                      />
                    )}
                    {!!notes.length && (
                      <ObjectCardProperty
                        label="Notes"
                        value={
                          <StatusValues
                            values={notes}
                            linked={false}
                            stacked
                          />
                        }
                      />
                    )}
                    {hasSources && (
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
                ) : (
                  <p className="person-status-note">
                    No additional details recorded.
                  </p>
                )}
            </div>
          );
        })}
      </ObjectCardDisclosure>
    ))}
  </>;
}
