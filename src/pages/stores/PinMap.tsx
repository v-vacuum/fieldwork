import { type KeyboardEvent, useEffect, useRef } from "react";
import { Button } from "../../ui/controls.tsx";
import { MapCanvas, MapMark, useMap } from "./MapCanvas.tsx";
import { PinShape } from "./Pin.tsx";
import { COUNTRY_VIEW, type Place, type Point } from "./places.ts";

const EXACT_ZOOM = 13;
const APPROXIMATE_ZOOM = 10;
const NUDGE_PX = 4;
const NUDGE_FAR_PX = 24;

const NUDGES: Record<string, readonly [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
};

function DraggablePin({ place, onMove }: { place: Place; onMove: (at: Point) => void }) {
  const map = useMap();
  const onKeyDown = (e: KeyboardEvent) => {
    const direction = NUDGES[e.key];
    if (!direction) return;
    e.preventDefault();
    const step = e.shiftKey ? NUDGE_FAR_PX : NUDGE_PX;
    const { x, y } = map.project(place);
    const to = map.unproject([x + direction[0] * step, y + direction[1] * step]);
    if (!map.getBounds().contains(to)) map.panTo(to);
    onMove({ lat: to.lat, lng: to.lng });
  };
  return (
    <MapMark at={place} onDragEnd={onMove}>
      <button type="button" className="pin" aria-label="Store pin. Use the arrow keys to move it." onKeyDown={onKeyDown}>
        <PinShape filled={!place.approximate} approximate={place.approximate} />
      </button>
    </MapMark>
  );
}

/** Follows the city being typed, but never moves the view out from under a pin someone placed. */
function FollowApproximate({ place }: { place: Place | null }) {
  const map = useMap();
  const shown = useRef(place);
  const lat = place?.approximate ? place.lat : null;
  const lng = place?.approximate ? place.lng : null;
  useEffect(() => {
    if (lat == null || lng == null || (shown.current?.lat === lat && shown.current.lng === lng)) return;
    shown.current = { lat, lng, approximate: true };
    map.jumpTo({ center: [lng, lat], zoom: APPROXIMATE_ZOOM });
  }, [map, lat, lng]);
  return null;
}

function AddPinButton({ onMove }: { onMove: (at: Point) => void }) {
  const map = useMap();
  const add = () => {
    const { lat, lng } = map.getCenter();
    onMove({ lat, lng });
  };
  return (
    <div className="map-add">
      <Button onClick={add}>Add pin here</Button>
    </div>
  );
}

export default function PinMap({ place, onMove }: { place: Place | null; onMove: (at: Point) => void }) {
  const zoom = !place ? COUNTRY_VIEW.zoom : place.approximate ? APPROXIMATE_ZOOM : EXACT_ZOOM;
  return (
    <MapCanvas label="Store position" center={place ?? COUNTRY_VIEW.center} zoom={zoom} scrollZoom={false} keyboard={false} onClick={onMove}>
      <FollowApproximate place={place} />
      {place ? <DraggablePin place={place} onMove={onMove} /> : <AddPinButton onMove={onMove} />}
    </MapCanvas>
  );
}
