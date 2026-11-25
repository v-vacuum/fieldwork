import type { Place, Point } from "./places.ts";

const WORLD_PX = 512;
const CLUSTER_RADIUS_PX = 30;
const FAN_RADIUS_PX = 20;

/** From this zoom on, pins that still touch fan out instead of merging. */
export const SEPARATE_ZOOM = 14;

export type Pinned<T> = T & { place: Place };
export type Mark<T> =
  | { kind: "pin"; store: Pinned<T>; offset: [number, number] }
  | { kind: "cluster"; key: string; stores: Pinned<T>[]; at: Point };

const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;

/** Web Mercator pixel position, matching the map's own projection. */
function project({ lat, lng }: Point, zoom: number) {
  const size = WORLD_PX * 2 ** zoom;
  const sin = Math.sin((lat * Math.PI) / 180);
  return {
    x: ((lng + 180) / 360) * size,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * size,
  };
}

/**
 * Merges pins that would overlap at this zoom. The store named by `alone` always keeps its own
 * pin so a selection never disappears into a cluster.
 */
export function clusterStores<T extends { id: number }>(stores: Pinned<T>[], zoom: number, alone: number | null): Mark<T>[] {
  const groups: { x: number; y: number; members: Pinned<T>[] }[] = [];
  const marks: Mark<T>[] = [];
  for (const store of stores) {
    if (store.id === alone) {
      marks.push({ kind: "pin", store, offset: [0, 0] });
      continue;
    }
    const { x, y } = project(store.place, zoom);
    const near = groups.find((g) => Math.hypot(g.x - x, g.y - y) < CLUSTER_RADIUS_PX);
    if (near) near.members.push(store);
    else groups.push({ x, y, members: [store] });
  }
  for (const { members } of groups) {
    if (members.length === 1) {
      marks.push({ kind: "pin", store: members[0], offset: [0, 0] });
    } else if (zoom < SEPARATE_ZOOM) {
      marks.push({
        kind: "cluster",
        key: members.map((m) => m.id).join("-"),
        stores: members,
        at: { lat: mean(members.map((m) => m.place.lat)), lng: mean(members.map((m) => m.place.lng)) },
      });
    } else {
      for (const [i, store] of members.entries()) {
        const angle = (i / members.length) * 2 * Math.PI - Math.PI / 2;
        marks.push({ kind: "pin", store, offset: [Math.cos(angle) * FAN_RADIUS_PX, Math.sin(angle) * FAN_RADIUS_PX] });
      }
    }
  }
  return marks;
}
