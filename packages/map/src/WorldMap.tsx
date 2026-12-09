import { ReactNode, useEffect, useRef, useState, useImperativeHandle, MouseEvent, Ref, type CSSProperties } from 'react';
import { AttachedPopoverCard, cn, useAttachedHover, usePopoverCardState } from '@globalise/design';
import drawMap, { type MapInteraction } from './drawMap';
import classes from './WorldMap.module.css';

import type { GeoJsonProperties, Feature, FeatureCollection, Point, LineString } from 'geojson';

export type WorldMapProps<P extends GeoJsonProperties = GeoJsonProperties> = {
  className?: string;
  style?: CSSProperties;
  places?: FeatureCollection<Point, P>;
  voyages?: FeatureCollection<LineString, P>;
  // The radius of the dot of a place, in pixels; 5 without it. As a function: of each place, for
  // dots whose size says something, such as a number of documents
  placeRadius?: number | ((place: Feature<Point, P>) => number);
  renderPopoverPlace?: (place: Feature<Point, P>) => ReactNode;
  renderPopoverVoyage?: (voyage: Feature<LineString, P>) => ReactNode;
  onClickPlace?: (place: Feature<Point, P>) => void;
  onClickVoyage?: (voyage: Feature<LineString, P>) => void;
  ref: Ref<WorldMapHandler>;
};

export type WorldMapHandler = {
  rotateTo: (coordinates: [number, number]) => void;
};

export default function WorldMap<P extends GeoJsonProperties = GeoJsonProperties>({
  className,
  style,
  places,
  voyages,
  placeRadius,
  renderPopoverPlace,
  renderPopoverVoyage,
  onClickPlace,
  onClickVoyage,
  ref,
}: WorldMapProps<P>) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [popoverAnchor, setPopoverAnchor] = useState<HTMLSpanElement | null>(null);
  const mapInteractionRef = useRef<MapInteraction<P>>(null);

  // Whether the pointer is on a place or voyage. The card of the one it was on last stays open
  // while the pointer goes to the card, as the card of a tag in the viewer does
  const [isHovered, setIsHovered] = useState(false);

  const [coordinates, setCoordinates] = useState([0, 0]);
  const [hoveredPlace, setHoveredPlace] = useState<Feature<Point, P> | null>(null);
  const [hoveredVoyage, setHoveredVoyage] = useState<Feature<LineString, P> | null>(null);

  const showPlacePopover = !!(renderPopoverPlace && hoveredPlace);
  const showVoyagePopover = !!(renderPopoverVoyage && hoveredVoyage);

  function handleHover(e: MouseEvent<HTMLCanvasElement>) {
    const interaction = mapInteractionRef.current;
    const canvas = canvasRef.current;
    if (!interaction || !canvas) {
      return;
    }
    const place = interaction.overPlace(e.nativeEvent);
    const voyage = place ? null : interaction.overVoyage(e.nativeEvent);
    if (!place && !voyage) {
      handleLeave();
      return;
    }
    setIsHovered(true);
    // The card is anchored where the pointer came onto the place, and stays there
    if (place !== hoveredPlace || voyage !== hoveredVoyage) {
      const rect = canvas.getBoundingClientRect();
      setCoordinates([e.nativeEvent.clientX - rect.left, e.nativeEvent.clientY - rect.top]);
      setHoveredPlace(place);
      setHoveredVoyage(voyage);
    }
  }

  function handleLeave() {
    setIsHovered(false);
  }

  function closePopover() {
    setIsHovered(false);
    setHoveredPlace(null);
    setHoveredVoyage(null);
  }

  function handleClick(e: MouseEvent<HTMLCanvasElement>) {
    if (mapInteractionRef.current) {
      if (onClickPlace) {
        const place = mapInteractionRef.current.overPlace(e.nativeEvent);
        if (place) {
          onClickPlace(place);
          return;
        }
      }

      if (onClickVoyage) {
        const voyage = mapInteractionRef.current.overVoyage(e.nativeEvent);
        if (voyage) {
          onClickVoyage(voyage);
          return;
        }
      }
    }
  }

  useEffect(() => {
    if (canvasRef.current) {
      mapInteractionRef.current = drawMap(canvasRef.current, places, voyages, placeRadius);
    }
  }, [places, voyages, placeRadius]);

  useImperativeHandle(ref, () => ({
    rotateTo: (coordinates: [number, number]) => {
      if (mapInteractionRef.current) {
        mapInteractionRef.current.rotateTo(coordinates);
      }
    },
  }), []);

  return (
    <div className={cn(classes.worldMap, className)} style={style}>
      <canvas ref={canvasRef} aria-label="World map"
        onMouseMove={handleHover} onMouseLeave={handleLeave} onClick={handleClick}/>

      <span ref={setPopoverAnchor} className={classes.anchor} aria-hidden="true"
        style={{ left: coordinates[0], top: coordinates[1] }}/>

      {(showPlacePopover || showVoyagePopover) && popoverAnchor && (
        // A card of its own for every place that the pointer comes onto
        <MapPopover key={`${coordinates[0]}-${coordinates[1]}`} anchor={popoverAnchor} isHovered={isHovered} onClose={closePopover}>
          {showPlacePopover
            ? renderPopoverPlace(hoveredPlace)
            : showVoyagePopover ? renderPopoverVoyage(hoveredVoyage) : null}
        </MapPopover>
      )}
    </div>
  );
}

/**
 * What is said about the place or voyage under the pointer, in the popover card of the design
 * package: placed as the card of a tag in the viewer is, and open while the pointer is on the
 * place or on the card itself, so that a link in the card can be clicked. (The direction of
 * upstream PR #192, which gives the globe of a person's places the same card.)
 */
function MapPopover({ anchor, isHovered, onClose, children }: {
  anchor: HTMLElement;
  isHovered: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const state = usePopoverCardState(anchor, {
    hasContent: true,
    onOpenChange: (isOpen) => {
      if (!isOpen) {
        onClose();
      }
    },
  });
  useAttachedHover(state, { isHovered, openImmediately: true });

  return <AttachedPopoverCard state={state} label="Preview of the place under the pointer" content={children}/>;
}
