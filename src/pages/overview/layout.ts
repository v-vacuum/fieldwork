import { useCallback, useState } from "react";

export const TILE_IDS = ["attention", "upcoming", "active", "week", "budget", "margin", "campaigns", "clients"] as const;
export type TileId = (typeof TILE_IDS)[number];

export type Size = { w: number; h: number };
export type Rect = Size & { x: number; y: number };
export type Layout = { order: readonly TileId[]; sizes: Readonly<Record<TileId, Size>> };
/** Which vertical edge moves when a tile's width changes. */
export type Side = "start" | "end";
export type Placement = Readonly<Record<TileId, Rect>>;

export const COLS = 12;
const MAX_ROWS = 24;

const MIN_SIZE: Record<TileId, Size> = {
  attention: { w: 4, h: 4 },
  upcoming: { w: 3, h: 3 },
  active: { w: 2, h: 2 },
  week: { w: 2, h: 2 },
  budget: { w: 2, h: 2 },
  margin: { w: 2, h: 2 },
  campaigns: { w: 4, h: 3 },
  clients: { w: 3, h: 3 },
};

export const DEFAULT_LAYOUT: Layout = {
  order: TILE_IDS,
  sizes: {
    attention: { w: 7, h: 7 },
    upcoming: { w: 5, h: 7 },
    active: { w: 3, h: 2 },
    week: { w: 3, h: 2 },
    budget: { w: 3, h: 2 },
    margin: { w: 3, h: 2 },
    campaigns: { w: 7, h: 5 },
    clients: { w: 5, h: 5 },
  },
};

/** With nothing to act on, the schedule leads and the attention tile shrinks. */
const CLEAR_LAYOUT: Layout = {
  order: ["upcoming", "attention", ...DEFAULT_LAYOUT.order.slice(2)],
  sizes: { ...DEFAULT_LAYOUT.sizes, upcoming: { w: 8, h: 5 }, attention: { w: 4, h: 5 } },
};

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

function clampSize(id: TileId, size: Size): Size {
  return { w: clamp(size.w, MIN_SIZE[id].w, COLS), h: clamp(size.h, MIN_SIZE[id].h, MAX_ROWS) };
}

/**
 * Places tiles in order, each in the first spot that fits reading left to right, top to bottom.
 * A tile narrows to a free gap when the gap is at least its minimum width, so tiles never overlap.
 */
export function place(layout: Layout): Placement {
  const taken: boolean[][] = [];
  const free = (x: number, y: number, h: number) => {
    for (let row = y; row < y + h; row++) if (taken[row]?.[x]) return false;
    return true;
  };
  const firstFit = (id: TileId): Rect => {
    const { w, h } = layout.sizes[id];
    const min = MIN_SIZE[id].w;
    for (let y = 0; ; y++) {
      for (let x = 0; x + min <= COLS; x++) {
        let gap = 0;
        while (gap < w && x + gap < COLS && free(x + gap, y, h)) gap++;
        if (gap >= min) return { x, y, w: gap, h };
      }
    }
  };
  const placed = layout.order.map((id) => {
    const rect = firstFit(id);
    for (let row = rect.y; row < rect.y + rect.h; row++) {
      taken[row] ??= [];
      for (let col = rect.x; col < rect.x + rect.w; col++) taken[row][col] = true;
    }
    return [id, rect] as const;
  });
  return Object.fromEntries(placed) as Placement;
}

export const rowCount = (placement: Placement) => Math.max(...TILE_IDS.map((id) => placement[id].y + placement[id].h));

export const DEFAULT_ROWS = rowCount(place(DEFAULT_LAYOUT));

/** Tile ids in the order they read on screen. */
export function visualOrder(placement: Placement): TileId[] {
  return [...TILE_IDS].sort((a, b) => placement[a].y - placement[b].y || placement[a].x - placement[b].x);
}

const within = (inner: Rect, outer: Rect) => inner.y >= outer.y && inner.y + inner.h <= outer.y + outer.h;
const sharesRows = (a: Rect, b: Rect) => a.y < b.y + b.h && b.y < a.y + a.h;

/** The smallest height difference between neighbours that another tile can slot into. */
const SLOT_ROWS = Math.min(...TILE_IDS.map((id) => MIN_SIZE[id].h));

/**
 * Resizes a tile. Tiles touching the moved edge give up or take the difference when they can.
 * Tiles in the same row grow along with it so rows stay level. They also follow a small shrink
 * unless it is detached; a larger one leaves them alone and opens a slot for other tiles.
 */
export function resize(
  layout: Layout,
  { id, target, side, detached = false }: { id: TileId; target: Size; side: Side; detached?: boolean },
): Layout {
  const placement = place(layout);
  const rect = placement[id];
  const neighbours = TILE_IDS.filter((n) => {
    const r = placement[n];
    const touches = side === "end" ? r.x === rect.x + rect.w : r.x + r.w === rect.x;
    return n !== id && touches && sharesRows(r, rect);
  });

  const size = clampSize(id, target);
  const room =
    side === "end"
      ? COLS - rect.x
      : rect.w + Math.min(rect.x, ...neighbours.map((n) => placement[n].w - MIN_SIZE[n].w));
  size.w = Math.min(size.w, room);

  const delta = size.w - rect.w;
  const sizes = { ...layout.sizes, [id]: size };
  // A taller neighbour borders other tiles too, so it only grows when the freed space is all its own.
  const follows =
    delta > 0
      ? neighbours.every((n) => placement[n].w - delta >= MIN_SIZE[n].w)
      : neighbours.every((n) => within(placement[n], rect));
  if (delta !== 0 && follows) {
    for (const n of neighbours) sizes[n] = { ...sizes[n], w: placement[n].w - delta };
  }
  const rise = size.h - rect.h;
  if (rise > 0 || (rise < 0 && rise > -SLOT_ROWS && !detached)) {
    for (const n of TILE_IDS) {
      const level = n !== id && placement[n].y === rect.y && placement[n].h === rect.h;
      if (level) sizes[n] = clampSize(n, { ...sizes[n], h: size.h });
    }
  }
  return { ...layout, sizes };
}

/** Moves a tile to an index in the order. */
export function reorder(layout: Layout, id: TileId, index: number): Layout {
  const order = layout.order.filter((t) => t !== id);
  order.splice(index, 0, id);
  return { ...layout, order };
}

/** Moves a tile to the nearest earlier or later index that changes where it sits on screen. */
export function step(layout: Layout, id: TileId, direction: -1 | 1): Layout | null {
  const before = place(layout)[id];
  for (let i = layout.order.indexOf(id) + direction; i >= 0 && i < layout.order.length; i += direction) {
    const next = reorder(layout, id, i);
    const after = place(next)[id];
    if (after.x !== before.x || after.y !== before.y) return next;
  }
  return null;
}

const isDefault = (layout: Layout) =>
  TILE_IDS.every(
    (id, i) =>
      layout.order[i] === id &&
      layout.sizes[id].w === DEFAULT_LAYOUT.sizes[id].w &&
      layout.sizes[id].h === DEFAULT_LAYOUT.sizes[id].h,
  );

const STORAGE_KEY = "fieldwork-overview-layout-v1";

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isTileId = (v: unknown): v is TileId => TILE_IDS.some((id) => id === v);
const isInteger = (v: unknown): v is number => Number.isInteger(v);

/** Rebuilds a layout from storage. Anything unrecognised falls back to that tile's default. */
function parseLayout(raw: string | null): Layout {
  if (!raw) return DEFAULT_LAYOUT;
  const data: unknown = JSON.parse(raw);
  if (!isRecord(data)) return DEFAULT_LAYOUT;
  const saved = Array.isArray(data.order) ? data.order.filter(isTileId) : [];
  const order = [...new Set([...saved, ...TILE_IDS])];
  const sizes = { ...DEFAULT_LAYOUT.sizes };
  if (isRecord(data.sizes)) {
    for (const id of TILE_IDS) {
      const size = data.sizes[id];
      if (isRecord(size) && isInteger(size.w) && isInteger(size.h)) sizes[id] = clampSize(id, { w: size.w, h: size.h });
    }
  }
  return { order, sizes };
}

function readLayout(): Layout {
  try {
    return parseLayout(localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_LAYOUT;
  }
}

/** The saved layout, or a default that suits whether anything needs attention. */
export function useLayout(clear: boolean) {
  const [saved, setState] = useState(readLayout);
  const setLayout = useCallback((next: Layout) => {
    setState(next);
    try {
      if (isDefault(next)) localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Storage can be unavailable; the layout still applies for this visit.
    }
  }, []);
  const reset = useCallback(() => setLayout(DEFAULT_LAYOUT), [setLayout]);
  const customised = !isDefault(saved);
  return { layout: clear && !customised ? CLEAR_LAYOUT : saved, setLayout, reset, customised };
}
