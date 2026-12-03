import { useDeferredValue, useEffect, useMemo, useRef } from 'react';
import { useIsFetching, useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { Feature, FeatureCollection, Point } from 'geojson';
import { createObjectCardPath, idBase } from '@globalise/common/uri';
import { WorldMap } from '@globalise/map';
import type { ResultPoint } from './elasticsearch/resultPoints.server';
import { tabDefinitions } from './fields/tabs';
import resultPointsQueryOptions, { resultPointsQueryKey } from './queries/resultPointsQueryOptions';
import type { GlobaliseSearchState } from './utils/getSearchState';
import { toNumberText } from './utils/pages';
import { useActiveIndex } from './utils/useActiveIndex';
import { useLatestGlobaliseSearchState } from './utils/useGlobaliseSearchState';
import Facet from './Facet';
import classes from './ResultsGlobe.module.css';

type Place = { id: string; label: string };

// What the globe of `@globalise/map` can be asked to do
type Globe = { rotateTo: (coordinates: [number, number]) => void };

/**
 * The results of the open tab on a globe, under its facets (the design of
 * glob-portal-infomodel#158): every result with coordinates is a dot. The pointer on a dot names
 * it, a click opens its card. Drag to turn the globe, scroll to zoom.
 */
export default function ResultsGlobe() {
  const activeIndex = useActiveIndex();
  const isFetching = useIsFetching({ queryKey: resultPointsQueryKey(activeIndex) }) > 0;

  return (
    <Facet label="Map" isPending={isFetching}>
      <GlobeOfSearch/>
    </Facet>
  );
}

function GlobeOfSearch() {
  // While the spelling variants of a new query load, the globe of the search before stays
  const searchState = useLatestGlobaliseSearchState();
  return searchState ? <Globe searchState={searchState}/> : null;
}

function Globe({ searchState }: { searchState: GlobaliseSearchState }) {
  const activeIndex = useActiveIndex();
  const navigate = useNavigate();
  const globe = useRef<Globe>(null);
  const { data: { points, total } } = useSuspenseQuery(resultPointsQueryOptions(activeIndex, useDeferredValue(searchState)));
  const places = useMemo(() => toFeatures(points), [points]);

  // Turns to where the results are: the middle of them
  useEffect(() => {
    if (points.length > 0) {
      globe.current?.rotateTo(toMiddle(points));
    }
  }, [points]);

  if (points.length === 0) {
    return <p className={classes.note} data-test="globe-empty">None of these {tabDefinitions[activeIndex].results} have coordinates.</p>;
  }

  return (
    <div data-test="results-globe">
      <WorldMap ref={globe} className={classes.globe} places={places}
        renderPopoverPlace={({ properties }) => <span className={classes.name}>{properties.label}</span>}
        onClickPlace={({ properties }) => {
          const card = createObjectCardPath(`${idBase}/${properties.id}`);
          if (card) {
            void navigate({ href: card });
          }
        }}/>
      <p className={classes.note}>
        {points.length < total
          ? `The first ${toNumberText(points.length)} of ${toNumberText(total)} ${tabDefinitions[activeIndex].results} with coordinates.`
          : `${toNumberText(total)} ${tabDefinitions[activeIndex].results} with coordinates.`}
        {' '}Click a dot to open its card.
      </p>
    </div>
  );
}

function toFeatures(points: readonly ResultPoint[]): FeatureCollection<Point, Place> {
  return {
    type: 'FeatureCollection',
    features: points.map(([id, label, longitude, latitude]): Feature<Point, Place> => ({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [longitude, latitude] },
      properties: { id, label },
    })),
  };
}

// The middle of the points on the globe: the mean of their directions, which also holds across
// the date line, where the mean of the longitudes itself is on the other side of the world
function toMiddle(points: readonly ResultPoint[]): [longitude: number, latitude: number] {
  const toRadians = Math.PI / 180;
  const sum = points.reduce(([x, y, z], [, , longitude, latitude]) => [
    x + Math.cos(latitude * toRadians) * Math.cos(longitude * toRadians),
    y + Math.cos(latitude * toRadians) * Math.sin(longitude * toRadians),
    z + Math.sin(latitude * toRadians),
  ], [0, 0, 0]);
  return [Math.atan2(sum[1], sum[0]) / toRadians, Math.atan2(sum[2], Math.hypot(sum[0], sum[1])) / toRadians];
}
