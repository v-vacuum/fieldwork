import {
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import {
  COLS,
  DEFAULT_ROWS,
  type Layout,
  type Placement,
  type Rect,
  type Side,
  type TileId,
  place,
  reorder,
  resize,
  rowCount,
  step,
  visualOrder,
} from "./layout.ts";

export type Tile = {
  title: string;
  count?: number;
  action?: ReactNode;
  variant?: "list" | "figure";
  body: ReactNode;
};

/** Narrower than this, tiles stack in one column and the layout can't be changed. */
const STACK_BELOW = 680;
const DRAG_THRESHOLD = 4;
const SCROLL_EDGE = 56;
const SCROLL_STEP = 12;
const SETTLE_MS = 180;

type Gesture = { id: TileId; kind: "move" | "resize"; preview: Layout; from: Rect };
type Drag = { move: (x: number, y: number) => void; commit: () => void; cancel: () => void };

const rectStyle = (r: Rect): CSSProperties => ({ "--x": r.x, "--y": r.y, "--w": r.w, "--h": r.h }) as CSSProperties;

export function Bento({
  tiles,
  layout,
  onChange,
}: {
  tiles: Record<TileId, Tile>;
  layout: Layout;
  onChange: (next: Layout) => void;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const tileRefs = useRef(new Map<TileId, HTMLElement>());
  const stopTracking = useRef<(() => void) | null>(null);
  const [stacked, setStacked] = useState(false);
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const hintId = useId();

  useLayoutEffect(() => {
    const el = grid.current;
    if (!el) return;
    const update = () => setStacked(el.clientWidth < STACK_BELOW);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => () => stopTracking.current?.(), []);

  const committed = place(layout);
  const shown = gesture ? place(gesture.preview) : committed;
  // Committed order during a gesture too: moving the dragged element in the DOM would end the drag.
  const order = visualOrder(committed);

  const measure = () => {
    const el = grid.current!;
    const gap = Number.parseFloat(getComputedStyle(el).columnGap);
    return { colPitch: (el.clientWidth + gap) / COLS, rowPitch: (el.clientHeight + gap) / rowCount(committed) };
  };

  const describeSize = (id: TileId, placement: Placement) =>
    `${tiles[id].title}: ${placement[id].w} of ${COLS} columns wide, ${placement[id].h} rows tall.`;
  const describePosition = (id: TileId, placement: Placement) =>
    `${tiles[id].title}: position ${visualOrder(placement).indexOf(id) + 1} of ${order.length}.`;

  /** Follows one pointer until release. Escape or a cancelled pointer restores the starting layout. */
  const track = (e: ReactPointerEvent, drag: Drag) => {
    const { pointerId } = e;
    const startScroll = window.scrollY;
    const last = { x: e.clientX, y: e.clientY };
    let frame = 0;
    const emit = () => drag.move(last.x, last.y + window.scrollY - startScroll);
    const autoScroll = () => {
      const edge = last.y < SCROLL_EDGE ? -SCROLL_STEP : last.y > window.innerHeight - SCROLL_EDGE ? SCROLL_STEP : 0;
      const before = window.scrollY;
      if (edge) window.scrollBy(0, edge);
      if (window.scrollY !== before) emit();
      frame = requestAnimationFrame(autoScroll);
    };
    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return;
      if (!frame) frame = requestAnimationFrame(autoScroll);
      last.x = ev.clientX;
      last.y = ev.clientY;
      emit();
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("dragstart", onDragStart);
      document.documentElement.style.removeProperty("user-select");
      stopTracking.current = null;
    };
    // Dragging over an existing text selection would start a native drag, which cancels the pointer.
    const onDragStart = (ev: DragEvent) => ev.preventDefault();
    const finish = (outcome: () => void) => {
      stop();
      outcome();
    };
    const onUp = (ev: PointerEvent) => ev.pointerId === pointerId && finish(drag.commit);
    const onCancel = (ev: PointerEvent) => ev.pointerId === pointerId && finish(drag.cancel);
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      ev.preventDefault();
      ev.stopPropagation();
      finish(drag.cancel);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("dragstart", onDragStart);
    document.documentElement.style.setProperty("user-select", "none");
    stopTracking.current = stop;
  };

  const startResize = (e: ReactPointerEvent, id: TileId, axis: { x: Side | null; y: boolean }) => {
    if (e.button !== 0 || stopTracking.current) return;
    const { colPitch, rowPitch } = measure();
    const from = committed[id];
    const origin = { x: e.clientX, y: e.clientY };
    let preview = layout;
    setGesture({ id, kind: "resize", preview, from });
    track(e, {
      move: (x, y) => {
        const dx = axis.x ? Math.round((x - origin.x) / colPitch) * (axis.x === "start" ? -1 : 1) : 0;
        const dy = axis.y ? Math.round((y - origin.y) / rowPitch) : 0;
        const target = { w: from.w + dx, h: from.h + dy };
        preview = dx || dy ? resize(layout, { id, target, side: axis.x ?? "end" }) : layout;
        setGesture({ id, kind: "resize", preview, from });
      },
      commit: () => {
        setGesture(null);
        if (preview === layout) return;
        onChange(preview);
        setAnnouncement(describeSize(id, place(preview)));
      },
      cancel: () => setGesture(null),
    });
  };

  const startMove = (e: ReactPointerEvent, id: TileId) => {
    const el = tileRefs.current.get(id);
    if (e.button !== 0 || stopTracking.current || !el || !(e.target instanceof Element)) return;
    const onGrip = e.target.closest("[data-grip]") != null;
    if (!onGrip && e.target.closest("a, button")) return;
    // On touch screens the header still has to scroll the page, so only the grip drags.
    if (!onGrip && e.pointerType === "touch") return;
    const { colPitch, rowPitch } = measure();
    const from = committed[id];
    const origin = { x: e.clientX, y: e.clientY };
    const candidates = layout.order.map((_, i) => {
      const next = reorder(layout, id, i);
      return { next, rect: place(next)[id] };
    });
    const current = candidates[layout.order.indexOf(id)];
    let preview = layout;
    let lifted = false;

    /** Applies a change, then slides the tile from where it was let go to where it landed. */
    const settle = (apply: () => void) => {
      const before = el.getBoundingClientRect();
      el.style.transition = "none";
      el.style.translate = "";
      flushSync(apply);
      const after = el.getBoundingClientRect();
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        el.animate([{ translate: `${before.x - after.x}px ${before.y - after.y}px` }, { translate: "0 0" }], {
          duration: SETTLE_MS,
          easing: "ease-out",
        });
      }
      requestAnimationFrame(() => el.style.removeProperty("transition"));
    };

    track(e, {
      move: (x, y) => {
        const dx = x - origin.x;
        const dy = y - origin.y;
        if (!lifted && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
        lifted = true;
        el.style.translate = `${dx}px ${dy}px`;
        const distance = (r: Rect) => Math.hypot((r.x - from.x) * colPitch - dx, (r.y - from.y) * rowPitch - dy);
        const nearest = candidates.reduce((best, c) => (distance(c.rect) < distance(best.rect) - 1 ? c : best), current);
        preview = nearest === current ? layout : nearest.next;
        setGesture({ id, kind: "move", preview, from });
      },
      commit: () => {
        if (!lifted) return;
        settle(() => {
          setGesture(null);
          if (preview !== layout) onChange(preview);
        });
        if (preview !== layout) setAnnouncement(describePosition(id, place(preview)));
      },
      cancel: () => {
        if (lifted) settle(() => setGesture(null));
      },
    });
  };

  const applyFromKeyboard = (id: TileId, next: Layout, message: string) => {
    flushSync(() => onChange(next));
    setAnnouncement(message);
    tileRefs.current.get(id)?.scrollIntoView({ block: "nearest" });
  };

  const onMoveKey = (e: ReactKeyboardEvent, id: TileId) => {
    const earlier = e.key === "ArrowLeft" || e.key === "ArrowUp";
    if (!earlier && e.key !== "ArrowRight" && e.key !== "ArrowDown") return;
    e.preventDefault();
    const next = step(layout, id, earlier ? -1 : 1);
    if (next) applyFromKeyboard(id, next, describePosition(id, place(next)));
    else setAnnouncement(`${tiles[id].title} can't move any ${earlier ? "earlier" : "later"}.`);
  };

  const onResizeKey = (e: ReactKeyboardEvent, id: TileId) => {
    const rect = committed[id];
    const target = { w: rect.w, h: rect.h };
    if (e.key === "ArrowRight") target.w++;
    else if (e.key === "ArrowLeft") target.w--;
    else if (e.key === "ArrowDown") target.h++;
    else if (e.key === "ArrowUp") target.h--;
    else return;
    e.preventDefault();
    // A tile against the right edge has nowhere to grow but left.
    const side: Side = rect.x > 0 && rect.x + rect.w === COLS ? "start" : "end";
    const next = resize(layout, { id, target, side, detached: true });
    const after = place(next);
    if (after[id].w === rect.w && after[id].h === rect.h) {
      setAnnouncement(`${tiles[id].title} can't be resized further that way.`);
    } else {
      applyFromKeyboard(id, next, describeSize(id, after));
    }
  };

  return (
    <>
      <p className="sr-only" role="status">
        {announcement}
      </p>
      <p id={`${hintId}-move`} hidden>
        Press the arrow keys to move this tile.
      </p>
      <p id={`${hintId}-resize`} hidden>
        Press left and right to change the width, up and down to change the height.
      </p>
      <div
        ref={grid}
        className="bento"
        data-stacked={stacked}
        data-gesture={gesture?.kind}
        style={{ "--rows": rowCount(shown), "--default-rows": DEFAULT_ROWS } as CSSProperties}
      >
        {gesture && <div className="bento-slot" style={rectStyle(shown[gesture.id])} aria-hidden="true" />}
        {order.map((id) => {
          const tile = tiles[id];
          const active = gesture?.id === id ? gesture : null;
          const rect = active?.kind === "move" ? active.from : shown[id];
          return (
            <section
              key={id}
              ref={(el) => {
                if (el) tileRefs.current.set(id, el);
                return () => {
                  tileRefs.current.delete(id);
                };
              }}
              className="tile"
              data-tile={id}
              data-variant={tile.variant ?? "list"}
              data-gesture={active?.kind}
              aria-labelledby={`${hintId}-${id}`}
              style={rectStyle(rect)}
            >
              <header className="tile-head" onPointerDown={stacked ? undefined : (e) => startMove(e, id)}>
                {!stacked && (
                  <button
                    type="button"
                    className="tile-grip"
                    data-grip
                    aria-label={`Move ${tile.title}`}
                    aria-describedby={`${hintId}-move`}
                    onKeyDown={(e) => onMoveKey(e, id)}
                  >
                    <GripIcon />
                  </button>
                )}
                <h2 id={`${hintId}-${id}`}>
                  {tile.title}
                  {tile.count != null && <span className="tile-count">{tile.count}</span>}
                </h2>
                {tile.action}
              </header>
              <div className="tile-body">{tile.body}</div>
              {!stacked && (
                <>
                  {rect.x > 0 && (
                    <div className="tile-edge" data-edge="start" onPointerDown={(e) => startResize(e, id, { x: "start", y: false })} />
                  )}
                  {rect.x + rect.w < COLS && (
                    <div className="tile-edge" data-edge="end" onPointerDown={(e) => startResize(e, id, { x: "end", y: false })} />
                  )}
                  <div className="tile-edge" data-edge="bottom" onPointerDown={(e) => startResize(e, id, { x: null, y: true })} />
                  <button
                    type="button"
                    className="tile-corner"
                    aria-label={`Resize ${tile.title}`}
                    aria-describedby={`${hintId}-resize`}
                    onKeyDown={(e) => onResizeKey(e, id)}
                    onPointerDown={(e) => startResize(e, id, { x: "end", y: true })}
                  >
                    <CornerIcon />
                  </button>
                </>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}

const GRIP_ROWS = [4, 8, 12];

function GripIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
      {GRIP_ROWS.map((y) => (
        <g key={y}>
          <circle cx="6" cy={y} r="1.25" />
          <circle cx="10" cy={y} r="1.25" />
        </g>
      ))}
    </svg>
  );
}

function CornerIcon() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
      <path d="M13 6v3a4 4 0 0 1-4 4H6" />
    </svg>
  );
}
