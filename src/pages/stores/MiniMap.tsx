import { MapCanvas, MapMark } from "./MapCanvas.tsx";
import { PinShape } from "./Pin.tsx";
import type { Place } from "./places.ts";

const EXACT_ZOOM = 13;
const APPROXIMATE_ZOOM = 9.5;

/** A still map of one store. Remount it (key) when the place changes. */
export default function MiniMap({ name, place, upcoming }: { name: string; place: Place; upcoming: boolean }) {
  return (
    <MapCanvas label={`Map of ${name}`} center={place} zoom={place.approximate ? APPROXIMATE_ZOOM : EXACT_ZOOM} interactive={false}>
      <MapMark at={place}>
        <span className="pin" data-static="true">
          <PinShape filled={upcoming} approximate={place.approximate} />
        </span>
      </MapMark>
    </MapCanvas>
  );
}
