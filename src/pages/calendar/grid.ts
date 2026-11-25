import { type DragEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";
import type { EventSummary } from "../../../shared/api.ts";
import { addDays, endOfWeek, startOfWeek } from "../../../shared/dates.ts";
import type { OpenDay } from "./DayPopover.tsx";
import { type PeriodView, shiftPeriod } from "./model.ts";

/** What the month and week grids need from the page. */
export type GridProps = {
  /** The day with keyboard focus, or that last had it. */
  cursor: string;
  today: string;
  eventsOn: (date: string) => EventSummary[];
  /** Moves the cursor, turning the page when the day isn't in the period showing. */
  onGoTo: (date: string) => void;
  onOpenDay: (day: OpenDay) => void;
  /** True while a day popover is open, when a press elsewhere only dismisses it. */
  dayOpen: boolean;
  onMove: (event: EventSummary, date: string) => void;
};

/** Arrow keys, Home, End, Page Up and Page Down move between days; focus follows. */
export function useDayKeys(view: PeriodView, cursor: string, onGoTo: (date: string) => void) {
  const root = useRef<HTMLDivElement>(null);
  const followFocus = useRef(false);

  useEffect(() => {
    if (!followFocus.current) return;
    followFocus.current = false;
    root.current?.querySelector<HTMLElement>(`[data-day="${cursor}"]`)?.focus();
  }, [cursor]);

  const onKeyDown = (e: KeyboardEvent) => {
    const targets: Record<string, () => string> = {
      ArrowLeft: () => addDays(cursor, -1),
      ArrowRight: () => addDays(cursor, 1),
      ...(view === "month" && { ArrowUp: () => addDays(cursor, -7), ArrowDown: () => addDays(cursor, 7) }),
      Home: () => startOfWeek(cursor),
      End: () => endOfWeek(cursor),
      PageUp: () => shiftPeriod(view, cursor, -1),
      PageDown: () => shiftPeriod(view, cursor, 1),
    };
    if (e.metaKey || e.ctrlKey || e.altKey || !Object.hasOwn(targets, e.key)) return;
    e.preventDefault();
    const next = targets[e.key]();
    if (next === cursor) return;
    followFocus.current = true;
    onGoTo(next);
  };

  return { root, onKeyDown };
}

/** Dragging an event onto another day, today or later. */
export function useDayDrag(today: string, onMove: (event: EventSummary, date: string) => void) {
  const [dragging, setDragging] = useState<EventSummary | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const accepts = (date: string) => dragging != null && date !== dragging.date && date >= today;
  const end = () => {
    setDragging(null);
    setOver(null);
  };
  return {
    dragging,
    start: setDragging,
    end,
    /** Props for an element that stands for a day. */
    target: (date: string) => ({
      "data-drop": over === date ? true : undefined,
      "data-blocked": dragging != null && date !== dragging.date && !accepts(date) ? true : undefined,
      onDragOver: (e: DragEvent) => {
        if (!accepts(date)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        if (over !== date) setOver(date);
      },
      onDragLeave: (e: DragEvent<HTMLElement>) => {
        if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return;
        setOver((current) => (current === date ? null : current));
      },
      onDrop: (e: DragEvent) => {
        if (!dragging || !accepts(date)) return;
        e.preventDefault();
        onMove(dragging, date);
        end();
      },
    }),
  };
}
