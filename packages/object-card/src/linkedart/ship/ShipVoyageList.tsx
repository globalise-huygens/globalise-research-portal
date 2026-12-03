import { CardCopyAction } from '../../CardCopyAction.tsx';
import { CardOpenAction } from '../../CardOpenAction.tsx';
import { findByPath, findTimespan, getJsonUrl, getRecordedDates, url, type LinkedArtNode } from '@globalise/common';
import { ObjectCardDisclosure, ObjectCardProperty, ObjectCardPropertyList } from '@globalise/design';
import { StatusValues } from '../PersonCardBody.tsx';
import { RelationValue } from '../RelationLink.tsx';
import { SourceList } from '../SourceList.tsx';
import { TimespanValue } from '../TimespanValue.tsx';
import { RecordedDatesValue } from '../RecordedDatesValue.tsx';
import { RecordHierarchy } from '../RecordHierarchy.tsx';

export function ShipVoyageList({
  voyages,
  identifiers,
  focused,
}: {
  voyages: LinkedArtNode[];
  identifiers: string[];
  focused?: string;
}) {
  return (
    <RecordHierarchy
      records={voyages}
      focused={focused}
      renderRecord={(record, defaultExpanded) => (
        <ShipVoyage
          voyage={record}
          identifiers={identifiers}
          defaultExpanded={defaultExpanded}
        />
      )}
    />
  );
}

function ShipVoyage({
  voyage,
  identifiers,
  defaultExpanded,
}: {
  voyage: LinkedArtNode;
  identifiers: string[];
  defaultExpanded: boolean;
}) {
  const voyageUri = url(voyage);
  const timespan = findTimespan(voyage);
  const dates = timespan ? null : getRecordedDates(voyage);
  const sources = findByPath(voyage, ['referred_to_by']);
  const from = findByPath(voyage, ['moved_from']);
  const to = findByPath(voyage, ['moved_to']);
  return (
    <ObjectCardDisclosure
      defaultExpanded={defaultExpanded}
      summary={
        <div className="person-status-summary-content">
          <span className="person-status-summary-value">
            {from.length || to.length ? (
              <>
                From <ShipRoutePlaces places={from} /> to{' '}
                <ShipRoutePlaces places={to} />
              </>
            ) : (
              'Route not recorded'
            )}
            {timespan && (
              <>
                {' '}
                (<TimespanValue timespan={timespan} mode="event" />)
              </>
            )}
          </span>
          {dates && <RecordedDatesValue dates={dates} />}
        </div>
      }
    >
      <ObjectCardPropertyList className="person-status-details">
        <ObjectCardProperty
          label="Voyage ID"
          value={
            <span className="record-identifier">
              <RelationValue node={voyage} />
              {voyageUri && (
                <>
                  <CardCopyAction uri={voyageUri} label="Copy voyage URI" />
                  <CardOpenAction
                    url={getJsonUrl(voyageUri)}
                    label="Open voyage JSON-LD"
                  />
                </>
              )}
            </span>
          }
        />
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
        {!!from.length && (
          <ObjectCardProperty
            label="From"
            value={<StatusValues values={from} />}
          />
        )}
        {!!to.length && (
          <ObjectCardProperty label="To" value={<StatusValues values={to} />} />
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

function ShipRoutePlaces({ places }: { places: LinkedArtNode[] }) {
  if (!places.length) {
    return <>place not recorded</>;
  }
  return (
    <>
      <StatusValues values={places} />
    </>
  );
}

