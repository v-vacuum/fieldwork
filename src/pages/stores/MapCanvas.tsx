import { AttributionControl, Map as MapLibre, type MapMouseEvent, Marker, setWorkerUrl } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";
import { createContext, type ReactNode, use, useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Button } from "../../ui/controls.tsx";
import { MinusIcon, PlusIcon } from "./icons.tsx";
import type { Point } from "./places.ts";

setWorkerUrl(workerUrl);

const STYLE_URL = {
  light: "https://tiles.openfreemap.org/styles/positron",
  dark: "https://tiles.openfreemap.org/styles/dark",
} as const;

const MAX_ZOOM = 18;
/** Long enough for a slow connection, short enough that blocked tiles don't look like a hang. */
const BASEMAP_TIMEOUT_MS = 10_000;

/** Tile and style requests go to a third party, so the page they came from isn't disclosed. */
const transformRequest = (url: string) => ({ url, referrerPolicy: "no-referrer" as const });

const colorSchemeQuery = "(prefers-color-scheme: dark)";

function subscribeToScheme(onChange: () => void) {
  const media = matchMedia(colorSchemeQuery);
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  media.addEventListener("change", onChange);
  return () => {
    observer.disconnect();
    media.removeEventListener("change", onChange);
  };
}

const readScheme = () => (getComputedStyle(document.documentElement).colorScheme.includes("dark") ? "dark" : "light");

const MapContext = createContext<MapLibre | null>(null);

/** The surrounding map. Only for components rendered inside MapCanvas. */
export function useMap() {
  const map = use(MapContext);
  if (!map) throw new Error("useMap needs a MapCanvas above it.");
  return map;
}

type Basemap = "loading" | "ready" | "failed";

/**
 * A themed base map. Children render once the map exists, whether or not the background tiles
 * ever arrive, so pins stay usable offline. Throws during render when WebGL is unavailable;
 * wrap it in MapSlot.
 */
export function MapCanvas({
  label,
  center,
  zoom,
  interactive = true,
  scrollZoom = interactive,
  keyboard = interactive,
  onClick,
  controls,
  children,
}: {
  label: string;
  /** Starting view. Later changes are ignored. */
  center: Point;
  zoom: number;
  interactive?: boolean;
  scrollZoom?: boolean;
  keyboard?: boolean;
  onClick?: (at: Point) => void;
  controls?: ReactNode;
  children?: ReactNode;
}) {
  const container = useRef<HTMLDivElement>(null);
  const scheme = useSyncExternalStore(subscribeToScheme, readScheme);
  const [map, setMap] = useState<MapLibre | null>(null);
  const [failure, setFailure] = useState<unknown>(null);
  const [basemap, setBasemap] = useState<Basemap>("loading");

  const create = useEffectEvent(
    () =>
      new MapLibre({
        container: container.current!,
        style: STYLE_URL[scheme],
        center,
        zoom,
        maxZoom: MAX_ZOOM,
        interactive,
        scrollZoom,
        keyboard,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        renderWorldCopies: false,
        attributionControl: false,
        transformRequest,
        locale: { "Map.Title": label },
      }),
  );
  const click = useEffectEvent((e: MapMouseEvent) => {
    if ((e.originalEvent.target as Element).closest("[data-map-mark]")) return;
    onClick?.({ lat: e.lngLat.lat, lng: e.lngLat.lng });
  });

  useEffect(() => {
    let created: MapLibre;
    try {
      created = create();
    } catch (err) {
      setFailure(err);
      return;
    }
    created.touchZoomRotate.disableRotation();
    created.addControl(new AttributionControl({ compact: false, customAttribution: [] }), "bottom-right");
    created.on("click", (e) => click(e));
    setMap(created);
    return () => {
      setMap(null);
      created.remove();
    };
  }, []);

  useEffect(() => {
    if (!map) return;
    let failed = false;
    const ready = () => setBasemap("ready");
    // A single tile can fail while the rest load, so any loaded tile settles it as ready.
    const onSource = (e: { tile?: unknown }) => {
      if (e.tile) ready();
    };
    const onIdle = () => {
      if (!failed) ready();
    };
    const onError = () => {
      failed = true;
      setBasemap((b) => (b === "loading" ? "failed" : b));
    };
    map.on("sourcedata", onSource);
    map.on("idle", onIdle);
    map.on("error", onError);
    const timer = setTimeout(() => setBasemap((b) => (b === "loading" ? "failed" : b)), BASEMAP_TIMEOUT_MS);
    return () => {
      clearTimeout(timer);
      map.off("sourcedata", onSource);
      map.off("idle", onIdle);
      map.off("error", onError);
    };
  }, [map, scheme]);

  const loadedScheme = useRef(scheme);
  useEffect(() => {
    if (!map || loadedScheme.current === scheme) return;
    loadedScheme.current = scheme;
    setBasemap("loading");
    map.setStyle(STYLE_URL[scheme], { diff: false });
  }, [map, scheme]);

  const retry = () => {
    setBasemap("loading");
    map?.setStyle(STYLE_URL[scheme], { diff: false });
  };

  if (failure) throw failure;

  return (
    <div className="map">
      <div ref={container} className="map-canvas" />
      {map && (
        <MapContext value={map}>
          {children}
          {interactive && (
            <div className="map-controls">
              <button type="button" className="map-control" aria-label="Zoom in" onClick={() => map.zoomIn()}>
                <PlusIcon />
              </button>
              <button type="button" className="map-control" aria-label="Zoom out" onClick={() => map.zoomOut()}>
                <MinusIcon />
              </button>
              {controls}
            </div>
          )}
        </MapContext>
      )}
      <div className="map-status" role="status">
        {basemap === "failed" && (
          <>
            <span>Map background didn’t load</span>
            {interactive && <Button onClick={retry}>Retry</Button>}
          </>
        )}
      </div>
    </div>
  );
}

/** Pins a React child to a spot on the surrounding map. */
export function MapMark({
  at,
  anchor = "bottom",
  offset,
  raised,
  onDragEnd,
  children,
}: {
  at: Point;
  anchor?: "bottom" | "center";
  offset?: [number, number];
  raised?: boolean;
  onDragEnd?: (at: Point) => void;
  children: ReactNode;
}) {
  const map = useMap();
  const [el] = useState(() => {
    const div = document.createElement("div");
    div.dataset.mapMark = "";
    return div;
  });
  const marker = useRef<Marker>(null);
  const { lat, lng } = at;
  const [dx, dy] = offset ?? [0, 0];
  const draggable = onDragEnd !== undefined;
  const dragged = useEffectEvent(() => {
    const end = marker.current?.getLngLat();
    if (end) onDragEnd?.({ lat: end.lat, lng: end.lng });
  });
  const place = useEffectEvent((m: Marker) => m.setLngLat([lng, lat]).setOffset([dx, dy]));

  useEffect(() => {
    const m = new Marker({ element: el, anchor, draggable });
    marker.current = m;
    place(m);
    m.addTo(map);
    m.on("dragend", () => dragged());
    return () => {
      marker.current = null;
      m.remove();
    };
  }, [map, el, anchor, draggable]);

  useEffect(() => {
    marker.current?.setLngLat([lng, lat]).setOffset([dx, dy]);
  }, [lat, lng, dx, dy]);

  useEffect(() => {
    el.style.zIndex = raised ? "1" : "";
  }, [el, raised]);

  return createPortal(children, el);
}
