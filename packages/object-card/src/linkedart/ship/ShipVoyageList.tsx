import { findByPath, findTimespan, getRecordedDates, url, type LinkedArtNode } from '@globalise/common';
import { ObjectCardDisclosure, ObjectCardProperty, ObjectCardPropertyList } from '@globalise/design';
import { StatusValues } from '../PersonCardBody.tsx';
import { RelationLink } from '../RelationLink.tsx';
import { SourceList } from '../SourceList.tsx';
import { TimespanValue } from '../TimespanValue.tsx';
import { RecordedDatesValue } from '../RecordedDatesValue.tsx';
import { useQueries } from '@tanstack/react-query';
import { entityResourceQueryOptions } from '../RelationValueResolver.ts';
import { buildVoyageHierarchy, uniqueVoyages, type VoyageHierarchyNode } from './ShipVoyageModel.ts';

export function ShipVoyageList({
  voyages,
  identifiers,
}: {
  voyages: LinkedArtNode[];
  identifiers: string[];
}) {
  const unique = uniqueVoyages(voyages);
  const results = useQueries({
    queries: unique.map((voyage) =>
      entityResourceQueryOptions(url(voyage) ?? ''),
    ),
  });
  const hierarchy = buildVoyageHierarchy(
    unique.map((voyage, index) => results[index].data ?? voyage),
  );
  return (
    <ol className="person-status-list ship-voyage-hierarchy">
      {hierarchy.map((node) => (
        <ShipVoyageNode key={node.key} node={node} identifiers={identifiers} />
      ))}
    </ol>
  );
}

function ShipVoyageNode({
  node,
  identifiers,
}: {
  node: VoyageHierarchyNode;
  identifiers: string[];
}) {
  return (
    <li>
      <ShipVoyage voyage={node.voyage} identifiers={identifiers} />
      {!!node.children.length && (
        <ol className="ship-voyage-nested-list">
          {node.children.map((child) => (
            <ShipVoyageNode
              key={child.key}
              node={child}
              identifiers={identifiers}
            />
          ))}
        </ol>
      )}
    </li>
  );
}

function ShipVoyage({
  voyage,
  identifiers,
}: {
  voyage: LinkedArtNode;
  identifiers: string[];
}) {
  const timespan = findTimespan(voyage);
  const dates = timespan ? null : getRecordedDates(voyage);
  const sources = findByPath(voyage, ['referred_to_by']);
  const from = findByPath(voyage, ['moved_from']);
  const to = findByPath(voyage, ['moved_to']);
  return (
    <ObjectCardDisclosure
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
          label="Voyage"
          value={<RelationLink node={voyage} />}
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

