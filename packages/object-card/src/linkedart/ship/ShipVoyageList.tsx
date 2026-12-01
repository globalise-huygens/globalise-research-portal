import { useEffect, useRef } from 'react';
import { useLocation } from '@globalise/router';
import { createObjectCardSplat } from '@globalise/common/uri';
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
  const list = useRef<HTMLOListElement>(null);
  const hash = useLocation({ select: (location) => location.hash });
  const pending = results.some((result) => result.isPending);
  useEffect(() => {
    if (!hash || pending) {return;}
    const anchor = decodeURIComponent(hash.replace(/^#/, ''));
    const target = document.getElementById(anchor);
    if (!target || !list.current?.contains(target)) {return;}
    let ancestor: HTMLElement | null = target;
    while (ancestor && list.current.contains(ancestor)) {
      const toggle = ancestor.querySelector<HTMLButtonElement>(
        ':scope > .disclosure > .disclosure-header .disclosure-toggle[aria-expanded="false"]',
      );
      toggle?.click();
      ancestor = ancestor.parentElement;
    }
    const frame = requestAnimationFrame(() =>
      target.scrollIntoView({ block: 'center' }),
    );
    return () => cancelAnimationFrame(frame);
  }, [hash, pending]);
  const hierarchy = buildVoyageHierarchy(
    unique.map((voyage, index) => results[index].data ?? voyage),
  );
  return (
    <ol ref={list} className="person-status-list ship-voyage-hierarchy">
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
  const anchor = node.voyage.id && createObjectCardSplat(node.voyage.id);
  return (
    <li id={anchor ?? undefined}>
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
  const voyageUri = url(voyage);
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

