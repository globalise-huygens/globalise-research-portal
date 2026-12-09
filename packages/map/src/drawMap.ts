import { zoom, type D3ZoomEvent } from 'd3-zoom';
import { transition } from 'd3-transition';
import { interpolate } from 'd3-interpolate';
import { pointer, select } from 'd3-selection';
import { geoPath, geoOrthographic, geoDistance, GeoSphere } from 'd3-geo';
import { feature } from 'topojson-client';
import handleDrag from './handleDrag';

import type { GeoJsonProperties, Feature, FeatureCollection, Point, LineString } from 'geojson';

import land50m from './land-50m.json' with { type: 'json' };
import land110m from './land-110m.json' with { type: 'json' };

export type MapInteraction<P extends GeoJsonProperties = GeoJsonProperties> = {
  rotateTo: ([lon, lat]: [number, number]) => void;
  overPlace: (e: MouseEvent) => Feature<Point, P> | null;
  overVoyage: (e: MouseEvent) => Feature<LineString, P> | null;
};

// @ts-expect-error Typing is correct
const ftLand110m = feature(land110m, land110m.objects.land);
// @ts-expect-error Typing is correct
const ftLand50m = feature(land50m, land50m.objects.land);

export default function drawMap<P extends GeoJsonProperties = GeoJsonProperties>(
  canvas: HTMLCanvasElement,
  places?: FeatureCollection<Point, P>,
  voyages?: FeatureCollection<LineString, P>,
  // The radius of the dot of a place, in pixels, or of each place by itself
  placeRadius: number | ((place: Feature<Point, P>) => number) = 5,
): MapInteraction<P> {
  const radiusOf = (place: Feature<Point, P>) => (typeof placeRadius === 'function' ? placeRadius(place) : placeRadius);
  // With a size of their own the largest dots are drawn first, so that a small one is not under a large one
  const sizedPlaces = typeof placeRadius === 'function' && places
    ? [...places.features].sort((a, b) => placeRadius(b) - placeRadius(a))
    : undefined;
  const renderLowScale = () => render(false);
  const renderAutoScale = () => render(true);

  function render(useAutoScale: boolean) {
    const land = useAutoScale ? determineLandScale() : ftLand110m;

    context.reset();

    context.beginPath();
    path(sphere);
    context.fillStyle = '#fff';
    context.fill();

    context.beginPath();
    path(land);
    context.fillStyle = '#000';
    context.fill();

    context.beginPath();
    path(sphere);
    context.strokeStyle = 'white';
    context.stroke();

    if (sizedPlaces) {
      // Each dot by itself, see-through and with a rim: dots that overlap are told apart
      context.fillStyle = 'rgb(128 128 128 / 0.7)';
      context.strokeStyle = 'rgb(64 64 64)';
      for (const place of sizedPlaces) {
        context.beginPath();
        path.pointRadius(radiusOf(place))(place);
        context.fill();
        context.stroke();
      }
    } else if (places) {
      context.beginPath();
      path(places);
      context.fillStyle = 'grey';
      context.fill();
    }

    if (voyages) {
      context.beginPath();
      path(voyages);
      context.lineWidth = 3;
      context.strokeStyle = 'grey';
      context.setLineDash([5, 3]);
      context.stroke();
    }
  }

  function determineLandScale() {
    const scaleFactor = projection.scale() / scale;
    return scaleFactor < 2 ? ftLand110m : ftLand50m;
  }

  function rotateTo([lon, lat]: [number, number]) {
    transition()
      .duration(1000 * (projection.scale() / scale))
      .tween('rotate', () => {
        const r = interpolate(projection.rotate(), [-lon, -lat]);
        return (t) => {
          projection.rotate(r(t) as [number, number] | [number, number, number]);
          renderLowScale();
        };
      });
  }

  // Where a place is on the canvas, when it is on the side of the globe that is in view: the
  // projection also gives a position for a place behind it. As upstream PR #192 has it
  function projectPlace(place: Feature<Point, P>) {
    const rotation = projection.rotate();
    const point = place.geometry.coordinates as [number, number];
    if (geoDistance(point, [-rotation[0], -rotation[1]]) > Math.PI / 2) {
      return null;
    }
    return projection(point);
  }

  function overPlace(e: MouseEvent) {
    const [mx, my] = pointer(e, canvas);

    if (places) {
      // The smallest dots first: the one on top where dots of a size of their own overlap
      for (const place of sizedPlaces ? [...sizedPlaces].reverse() : places.features) {
        const coordinates = projectPlace(place);
        if (!coordinates) {
          continue;
        }

        const dx = mx - coordinates[0];
        const dy = my - coordinates[1];
        // Within the dot, and for a small dot within 5 pixels of it
        if (dx * dx + dy * dy < Math.max(radiusOf(place), 5) ** 2) {
          return place;
        }
      }
    }

    return null;
  }

  function overVoyage(e: MouseEvent) {
    const [mx, my] = pointer(e, canvas);

    if (voyages) {
      for (const voyage of voyages.features) {
        for (let i = 0; i < voyage.geometry.coordinates.length - 1; i++) {
          const a = projection(voyage.geometry.coordinates[i] as [number, number]);
          const b = projection(voyage.geometry.coordinates[i + 1] as [number, number]);
          if (!a || !b) {
            continue;
          }

          const dx = b[0] - a[0];
          const dy = b[1] - a[1];

          const t = Math.max(0,
            Math.min(1,
              ((mx - a[0]) * dx + (my - a[1]) * dy) / (dx * dx + dy * dy)));

          const closestX = a[0] + t * dx;
          const closestY = a[1] + t * dy;

          if (Math.hypot(mx - closestX, my - closestY) <= 25) {
            return voyage;
          }
        }
      }
    }

    return null;
  }

   
  const context = canvas.getContext('2d')!;

  const width = canvas.offsetWidth;
  const height = width;
  canvas.width = width;
  canvas.height = height;

  const sphere = { type: 'Sphere' } satisfies GeoSphere;
  const projection = geoOrthographic()
    .fitExtent([[1, 1], [width - 1, height - 1]], sphere)
    .rotate([-110, 0]);
  const scale = projection.scale();
  const path = geoPath(projection, context).pointRadius(typeof placeRadius === 'function' ? 5 : placeRadius);

  // How many times larger the globe gets at most
  const largestZoom = 8;
  const zoomBehavior = zoom<HTMLCanvasElement, unknown>()
    .scaleExtent([1, largestZoom])
    .on('zoom', (e: D3ZoomEvent<HTMLCanvasElement, unknown>) => projection.scale(scale * e.transform.k))
    .on('zoom.render', renderLowScale)
    .on('end.render', renderAutoScale);

  select(canvas)
    .call(handleDrag(projection, [scale, scale * largestZoom])
      .on('drag.render', renderLowScale)
      // A pinch zooms in the drag, which keeps the touches from the zoom behaviour. After it the
      // zoom behaviour is told the scale, so that the wheel goes on from there; that renders too
      .on('end.render', () => zoomBehavior.scaleTo(select(canvas), projection.scale() / scale)))
    .call(zoomBehavior)
    .call(renderAutoScale)
    .node();

  return { rotateTo, overPlace, overVoyage };
}
