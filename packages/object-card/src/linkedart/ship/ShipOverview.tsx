import { findByPath, findTimespan, getRecordedDates, type LinkedArtNode } from '@globalise/common';
import { getPersonNameRecords } from '../PersonStatusModel.ts';
import { StatusValues } from '../PersonCardBody.tsx';
import { TimespanValue } from '../TimespanValue.tsx';
import { RecordedDatesValue } from '../RecordedDatesValue.tsx';
import { getShipTitle, getShipHistory } from './ShipModel.ts';
import { ShipEventLabel } from './ShipEvent.tsx';
export function ShipOverview({ entity }: { entity: LinkedArtNode }) {
  const title = getShipTitle(entity);
  const names = [
    ...new Set(getPersonNameRecords(entity).map((record) => record.name)),
  ].filter((name) => name !== title);
  const history = getShipHistory(entity).filter(
    ({ event }) =>
      !!findTimespan(event) ||
      !!getRecordedDates(event) ||
      findByPath(event, ['took_place_at']).length > 0,
  );
  if (!names.length && !history.length) {
    return null;
  }
  return (
    <div className="person-overview">
      {!!names.length && (
        <span className="person-overview-fact">also: {names.join(', ')}</span>
      )}
      {history.map(({ event, fallback }, index) => {
        const places = findByPath(event, ['took_place_at']);
        const timespan = findTimespan(event);
        const dates = timespan ? null : getRecordedDates(event);
        return (
          <span key={event.id ?? index} className="person-overview-fact">
            <ShipEventLabel event={event} fallback={fallback} />:{' '}
            {timespan ? (
              <TimespanValue timespan={timespan} mode="event" />
            ) : (
              dates && <RecordedDatesValue dates={dates} />
            )}
            {(!!timespan || !!dates) && !!places.length && ', '}
            <StatusValues values={places} />
          </span>
        );
      })}
    </div>
  );
}

