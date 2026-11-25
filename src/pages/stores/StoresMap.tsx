import { LngLatBounds } from "maplibre-gl";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type { LocationListItem } from "../../../shared/api.ts";
import { clusterStores, type Pinned, SEPARATE_ZOOM } from "./clusters.ts";
import { FitIcon } from "./icons.tsx";
import { MapCanvas, MapMark, useMap } from "./MapCanvas.tsx";
import { PinShape } from "./Pin.tsx";
import { COUNTRY_VIEW, type Point } from "./places.ts";

export type PinnedStore = Pinned<LocationListItem>;

const FIT_MAX_ZOOM = 13;
const FIT_PADDING = { top: 72, right: 64, bottom: 56, left: 64 };
const EDGE_PX = 40;
const SELECT_ZOOM = 12;
/** Clustering is recomputed in steps this fine, not on every animation frame. */
const ZOOM_STEP = 0.25;

type Props = {
  stores: PinnedStore[];
  activeId: number | null;
  selectedId: number | null;
  onActive: (id: number | null) => void;
  onSelect: (id: number, byKeyboard: boolean) => void;
  onClear: () => void;
  /** The details card floats over the map; a selected pin is moved out from under it. */
  card: () => HTMLElement | null;
};

const boundsOf = (points: Point[]) => points.reduce((b, p) => b.extend([p.lng, p.lat]), new LngLatBounds());

function useSteppedZoom() {
  const map = useMap();
  const read = () => Math.round(map.getZoom() / ZOOM_STEP) * ZOOM_STEP;
  const [zoom, setZoom] = useState(read);
  const update = useEffectEvent(() => setZoom(read()));
  useEffect(() => {
    const onZoom = () => update();
    map.on("zoom", onZoom);
    return () => {
      map.off("zoom", onZoom);
    };
  }, [map]);
  return zoom;
}

function describe(store: PinnedStore) {
  const events = store.upcoming_count === 0 ? "no upcoming events" : `${store.upcoming_count} upcoming`;
  return [store.name, store.city, events, store.place.approximate && "approximate spot"].filter(Boolean).join(", ");
}

function Pins({ stores, activeId, selectedId, onActive, onSelect, card }: Omit<Props, "onClear">) {
  const map = useMap();
  const zoom = useSteppedZoom();
  const marks = useMemo(() => clusterStores(stores, zoom, selectedId), [stores, zoom, selectedId]);

  const fit = useEffectEvent((animate: boolean) => {
    if (stores.length === 0) return;
    map.fitBounds(boundsOf(stores.map((s) => s.place)), { padding: FIT_PADDING, maxZoom: FIT_MAX_ZOOM, animate });
  });
  const ids = stores.map((s) => s.id).join();
  const fitted = useRef(false);
  useEffect(() => {
    // The first fit jumps into place; later ones glide to the new results.
    fit(fitted.current);
    fitted.current = true;
  }, [map, ids]);

  const reveal = useEffectEvent((id: number) => {
    const store = stores.find((s) => s.id === id);
    if (!store) return;
    const { x, y } = map.project(store.place);
    const box = map.getContainer().getBoundingClientRect();
    const cover = card()?.getBoundingClientRect();
    const [left, top] = [box.left + x, box.top + y];
    const covered =
      cover !== undefined &&
      left > cover.left - EDGE_PX &&
      left < cover.right + EDGE_PX &&
      top > cover.top - EDGE_PX &&
      top < cover.bottom + EDGE_PX;
    const outside = x < EDGE_PX || y < EDGE_PX || x > box.width - EDGE_PX || y > box.height - EDGE_PX;
    const crowded = clusterStores(stores, map.getZoom(), null).some((m) => m.kind === "cluster" && m.stores.some((s) => s.id === id));
    if (!covered && !outside && !crowded) return;
    map.easeTo({ center: store.place, zoom: crowded ? Math.max(map.getZoom(), SELECT_ZOOM) : map.getZoom() });
  });
  useEffect(() => {
    if (selectedId != null) reveal(selectedId);
  }, [map, selectedId]);

  const open = (members: PinnedStore[]) => {
    const places = members.map((m) => m.place);
    map.fitBounds(boundsOf(places), { padding: FIT_PADDING, maxZoom: SEPARATE_ZOOM });
  };

  return (
    <>
      {marks.map((mark) => {
        if (mark.kind === "cluster") {
          const upcoming = mark.stores.some((s) => s.upcoming_count > 0);
          return (
            <MapMark key={mark.key} at={mark.at} anchor="center">
              <button
                type="button"
                className="pin-cluster"
                data-filled={upcoming}
                data-active={mark.stores.some((s) => s.id === activeId)}
                aria-label={`${mark.stores.length} stores here. Zoom in.`}
                onClick={() => open(mark.stores)}
              >
                {mark.stores.length}
              </button>
            </MapMark>
          );
        }
        const { store, offset } = mark;
        const active = store.id === activeId;
        const selected = store.id === selectedId;
        return (
          <MapMark key={store.id} at={store.place} offset={offset} raised={active || selected}>
            <button
              type="button"
              className="pin"
              data-active={active}
              data-selected={selected}
              aria-label={describe(store)}
              aria-pressed={selected}
              onMouseEnter={() => onActive(store.id)}
              onMouseLeave={() => onActive(null)}
              onFocus={() => onActive(store.id)}
              onBlur={() => onActive(null)}
              onClick={(e) => onSelect(store.id, e.detail === 0)}
            >
              <PinShape filled={store.upcoming_count > 0} approximate={store.place.approximate} />
              {(active || selected) && (
                <span className="pin-label" aria-hidden="true">
                  {store.name}
                </span>
              )}
            </button>
          </MapMark>
        );
      })}
    </>
  );
}

function FitButton({ stores }: { stores: PinnedStore[] }) {
  const map = useMap();
  const fit = () => map.fitBounds(boundsOf(stores.map((s) => s.place)), { padding: FIT_PADDING, maxZoom: FIT_MAX_ZOOM });
  return (
    <button type="button" className="map-control" aria-label="Show all stores" disabled={stores.length === 0} onClick={fit}>
      <FitIcon />
    </button>
  );
}

export default function StoresMap({ onClear, ...props }: Props) {
  const { stores } = props;
  return (
    <MapCanvas label="Map of stores" center={COUNTRY_VIEW.center} zoom={COUNTRY_VIEW.zoom} controls={<FitButton stores={stores} />} onClick={onClear}>
      <Pins {...props} />
    </MapCanvas>
  );
}
