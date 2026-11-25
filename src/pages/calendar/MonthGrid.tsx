import { useLayoutEffect, useRef, useState } from "react";
import { monthWeeks, startOfMonth } from "../../../shared/dates.ts";
import { EventChip } from "./EventChip.tsx";
import { type GridProps, useDayDrag, useDayKeys } from "./grid.ts";
import { dayNumber, fullDay, periodTitle, plural, weekdayLong, weekdayShort } from "./model.ts";

/* Pixel heights that calendar.css gives these parts; keep the two in step. */
const CELL_CHROME = 37;
const CHIP = 38;
const DENSE_CHIP = 22;
const GAP = 2;

const stackHeight = (count: number, each: number) => count * (each + GAP) - GAP;

/** How a day's events fit its cell: roomy if they all can, else compact, else compact with the rest behind "more". */
function fitDay(count: number, height: number): { dense: boolean; shown: number } {
  if (stackHeight(count, CHIP) <= height) return { dense: false, shown: count };
  if (stackHeight(count, DENSE_CHIP) <= height) return { dense: true, shown: count };
  return { dense: true, shown: Math.max(0, Math.floor((height + GAP) / (DENSE_CHIP + GAP)) - 1) };
}

export function MonthGrid({ cursor, today, eventsOn, onGoTo, onOpenDay, dayOpen, onMove }: GridProps) {
  const weeks = monthWeeks(cursor);
  const { root, onKeyDown } = useDayKeys("month", cursor, onGoTo);
  const drag = useDayDrag(today, onMove);
  const [rowHeight, setRowHeight] = useState(0);
  const firstRow = useRef<HTMLDivElement>(null);
  const dismissing = useRef(false);

  useLayoutEffect(() => {
    const el = firstRow.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setRowHeight(el.clientHeight));
    observer.observe(el);
    setRowHeight(el.clientHeight);
    return () => observer.disconnect();
  }, []);

  const month = startOfMonth(cursor).slice(0, 7);
  const activate = (date: string) => {
    if (date.slice(0, 7) === month) onGoTo(date);
  };

  return (
    <div
      ref={root}
      role="grid"
      aria-label={periodTitle("month", cursor)}
      className="cal-month"
      data-dragging={drag.dragging != null || undefined}
      onKeyDown={onKeyDown}
      onPointerDownCapture={() => {
        dismissing.current = dayOpen;
      }}
    >
      <div role="row" className="cal-weekdays">
        {weeks[0].map((date) => (
          <span key={date} role="columnheader" aria-label={weekdayLong(date)}>
            {weekdayShort(date)}
          </span>
        ))}
      </div>
      {weeks.map((week, i) => (
        <div key={i} ref={i === 0 ? firstRow : undefined} role="row" className="cal-week-row">
          {week.map((date) => {
            const events = eventsOn(date);
            const fit = fitDay(events.length, rowHeight - CELL_CHROME);
            const hidden = events.length - fit.shown;
            const current = date === cursor;
            const open = (anchor: HTMLElement) => {
              activate(date);
              onOpenDay({ date, anchor });
            };
            return (
              <div
                key={date}
                role="gridcell"
                tabIndex={current ? 0 : -1}
                className="cal-cell"
                data-day={date}
                data-outside={date.slice(0, 7) !== month || undefined}
                aria-current={date === today ? "date" : undefined}
                aria-label={`${fullDay(date)}, ${events.length === 0 ? "no events" : plural(events.length, "event")}`}
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest("a, button")) return;
                  if (!dismissing.current) open(e.currentTarget);
                }}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
                  e.preventDefault();
                  open(e.currentTarget);
                }}
                {...drag.target(date)}
              >
                <span className="cal-date tabular" aria-hidden="true">
                  {dayNumber(date)}
                </span>
                {events.slice(0, fit.shown).map((e) => (
                  <EventChip
                    key={e.id}
                    event={e}
                    dense={fit.dense}
                    tabbable={current}
                    dragging={drag.dragging?.id === e.id}
                    onActivate={activate}
                    onDragStart={drag.start}
                    onDragEnd={drag.end}
                  />
                ))}
                {hidden > 0 && (
                  <button
                    type="button"
                    className="cal-more"
                    tabIndex={current ? 0 : -1}
                    onClick={(e) => {
                      if (!dismissing.current) open(e.currentTarget);
                    }}
                  >
                    +{hidden} more
                    <span className="sr-only"> on {fullDay(date)}</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
