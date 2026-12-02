import { useEffect, useRef } from 'react';
import { CardCopyAction } from '../../CardCopyAction.tsx';
import { CardOpenAction } from '../../CardOpenAction.tsx';
import { findByPath, findTimespan, getJsonUrl, getRecordedDates, url, type LinkedArtNode } from '@globalise/common';
import { ObjectCardDisclosure, ObjectCardProperty, ObjectCardPropertyList } from '@globalise/design';
import { StatusValues } from '../PersonCardBody.tsx';
import { RelationValue } from '../RelationLink.tsx';
import { SourceList } from '../SourceList.tsx';
import { TimespanValue } from '../TimespanValue.tsx';
import { RecordedDatesValue } from '../RecordedDatesValue.tsx';
import { useQueries } from '@tanstack/react-query';
import { entityResourceQueryOptions } from '../RelationValueResolver.ts';
import { buildVoyageHierarchy, uniqueVoyages, type VoyageHierarchyNode } from './ShipVoyageModel.ts';

export function ShipVoyageList({
  voyages,
  identifiers,
  voyage,
}: {
  voyages: LinkedArtNode[];
  identifiers: string[];
  voyage?: string;
}) {
  const unique = uniqueVoyages(voyages);
  const results = useQueries({
    queries: unique.map((voyage) =>
      entityResourceQueryOptions(url(voyage) ?? ''),
    ),
  });
  if (results.some((result) => result.isPending)) {
    return null;
  }
  const hierarchy = buildVoyageHierarchy(
    unique.map((voyage, index) => results[index].data ?? voyage),
  );
  return (
    <ol className="person-status-list ship-voyage-hierarchy">
      {hierarchy.map((node) => (
        <ShipVoyageNode
          key={node.key}
          node={node}
          identifiers={identifiers}
          voyage={voyage}
        />
      ))}
    </ol>
  );
}

function ShipVoyageNode({
  node,
  identifiers,
  voyage,
}: {
  node: VoyageHierarchyNode;
  identifiers: string[];
  voyage?: string;
}) {
  const item = useRef<HTMLLIElement>(null);
  const isFocused = !!voyage && node.voyage.id === voyage;
  useEffect(() => {
    if (isFocused) {
      item.current?.scrollIntoView({ block: 'start' });
    }
  }, [isFocused]);
  return (
    <li ref={item}>
      <ShipVoyage
        voyage={node.voyage}
        identifiers={identifiers}
        defaultExpanded={containsVoyage(node, voyage)}
      />
      {!!node.children.length && (
        <ol className="ship-voyage-nested-list">
          {node.children.map((child) => (
            <ShipVoyageNode
              key={child.key}
              node={child}
              identifiers={identifiers}
              voyage={voyage}
            />
          ))}
        </ol>
      )}
    </li>
  );
}

function containsVoyage(node: VoyageHierarchyNode, uri?: string): boolean {
  return !!uri && (
    node.voyage.id === uri
    || node.children.some((child) => containsVoyage(child, uri))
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
            <span className="voyage-identifier">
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

