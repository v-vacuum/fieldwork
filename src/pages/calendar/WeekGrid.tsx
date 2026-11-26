import { type CSSProperties, type MouseEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { dateIn, startOfWeek } from "../../../shared/dates.ts";
import { timeRange } from "../../format.ts";
import { EventBlock } from "./EventChip.tsx";
import { type GridProps, useDayDrag, useDayKeys } from "./grid.ts";
import { PlusIcon } from "../../ui/icons.tsx";
import { dayNumber, fullDay, layoutDay, periodTitle, type Placed, plural, toMinutes, toTime, weekDays, weekdayShort } from "./model.ts";

/** Pixels per hour; calendar.css draws its hour lines from the same number. */
const HOUR = 56;
const DAY_MINUTES = 24 * 60;
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const WORKING_HOURS_START = 8 * 60;
/** Shorter events still get a block tall enough to read and click. */
const MIN_BLOCK_MINUTES = 30;
const SLOT_MINUTES = 30;
const NEW_EVENT_MINUTES = 5 * 60;
const MINUTE_MS = 60_000;
const SCROLL_MARGIN = 12;
const BLOCK_GAP = 2;
const FOLD_WIDTH = 30;
/** Below this height only one line of text fits a block. */
const ONE_LINE = 44;

const toPx = (minutes: number) => (minutes / 60) * HOUR;

/** The same clock times every week: hours are the agency's wall clock, so a daylight saving change doesn't bend the grid. */
function blockTime(start: string, end: string) {
  const top = Math.min(toMinutes(start), DAY_MINUTES - MIN_BLOCK_MINUTES);
  const height = Math.max(toMinutes(end) - top, MIN_BLOCK_MINUTES);
  return { top: toPx(top), height: toPx(height) - BLOCK_GAP };
}

function placedStyle({ event: e, column, columns, besideFold }: Placed) {
  const room = besideFold ? `(100% - ${FOLD_WIDTH}px)` : "100%";
  return {
    ...blockTime(e.start_time, e.end_time),
    left: `calc(${room} * ${column / columns})`,
    width: `calc(${room} / ${columns} - ${BLOCK_GAP}px)`,
  };
}

function useNow(timeZone: string) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), MINUTE_MS);
    return () => clearInterval(timer);
  }, []);
  const time = new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
  return { date: dateIn(now, timeZone), minutes: toMinutes(time) };
}

export type NewEventSlot = { date: string; start_time: string; end_time: string };

export function WeekGrid({
  cursor,
  today,
  timeZone,
  eventsOn,
  onGoTo,
  onOpenDay,
  dayOpen,
  onMove,
  onAdd,
}: GridProps & { timeZone: string; onAdd: (slot: NewEventSlot) => void }) {
  const days = weekDays(cursor);
  const week = startOfWeek(cursor);
  const { root, onKeyDown } = useDayKeys("week", cursor, onGoTo);
  const drag = useDayDrag(today, onMove);
  const now = useNow(timeZone);
  const scroller = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<NewEventSlot | null>(null);
  const draftButton = useRef<HTMLButtonElement>(null);
  const dismissing = useRef(false);

  const earliest = Math.min(WORKING_HOURS_START, ...days.flatMap((d) => eventsOn(d).map((e) => toMinutes(e.start_time))));
  const hasEvents = days.some((d) => eventsOn(d).length > 0);
  // Only a new week scrolls, so editing an event or a filter doesn't move the page under the person.
  const scrolledFor = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (scrolledFor.current === week) return;
    scrolledFor.current = week;
    scroller.current?.scrollTo({ top: toPx(hasEvents ? earliest : WORKING_HOURS_START) - SCROLL_MARGIN });
  }, [week, earliest, hasEvents]);

  useEffect(() => setDraft(null), [week]);
  useEffect(() => draftButton.current?.focus({ preventScroll: true }), [draft]);

  const onColumnClick = (date: string) => (e: MouseEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest("a, button") || dismissing.current) return;
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
    const start = Math.min(Math.floor(y / toPx(SLOT_MINUTES)) * SLOT_MINUTES, DAY_MINUTES - SLOT_MINUTES);
    onGoTo(date);
    setDraft({ date, start_time: toTime(start), end_time: toTime(Math.min(start + NEW_EVENT_MINUTES, DAY_MINUTES - 1)) });
  };

  return (
    <div ref={scroller} className="cal-week" tabIndex={-1}>
      <div
        ref={root}
        role="grid"
        aria-label={periodTitle("week", cursor)}
        className="cal-week-grid"
        data-dragging={drag.dragging != null || undefined}
        style={{ "--cal-hour": `${HOUR}px` } as CSSProperties}
        onPointerDownCapture={() => {
          dismissing.current = dayOpen;
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape" && draft) {
            setDraft(null);
            root.current?.querySelector<HTMLElement>(`[data-day="${draft.date}"]`)?.focus();
            return;
          }
          onKeyDown(e);
        }}
      >
        <div role="row" className="cal-week-head">
          <span className="cal-gutter" aria-hidden="true" />
          {days.map((date) => {
            const count = eventsOn(date).length;
            return (
              <div key={date} role="gridcell" aria-current={date === today ? "date" : undefined}>
                <button
                  type="button"
                  className="cal-week-day"
                  data-day={date}
                  tabIndex={date === cursor ? 0 : -1}
                  aria-label={`${fullDay(date)}, ${count === 0 ? "no events" : plural(count, "event")}`}
                  onFocus={() => onGoTo(date)}
                  onClick={(e) => {
                    if (!dismissing.current) onOpenDay({ date, anchor: e.currentTarget });
                  }}
                >
                  <span aria-hidden="true">{weekdayShort(date)}</span>
                  <span className="cal-date tabular" aria-hidden="true">
                    {dayNumber(date)}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
        <div role="row" className="cal-week-body">
          <div className="cal-gutter" aria-hidden="true">
            {HOURS.slice(1).map((h) => (
              <span key={h} className="cal-hour small muted tabular" style={{ top: toPx(h * 60) }}>
                {toTime(h * 60)}
              </span>
            ))}
          </div>
          {days.map((date) => {
            const { placed, folded } = layoutDay(eventsOn(date));
            return (
              <div key={date} role="gridcell" className="cal-column" data-today={date === today || undefined} onClick={onColumnClick(date)} {...drag.target(date)}>
                {draft?.date === date && (
                  <button
                    ref={draftButton}
                    type="button"
                    className="cal-draft"
                    style={{ ...blockTime(draft.start_time, draft.end_time), left: 0, right: BLOCK_GAP }}
                    onClick={() => {
                      setDraft(null);
                      onAdd(draft);
                    }}
                  >
                    <span className="row">
                      <PlusIcon aria-hidden="true" />
                      Add event
                    </span>
                    <span className="small tabular">{timeRange(draft.start_time, draft.end_time)}</span>
                  </button>
                )}
                {placed.map((p) => {
                  const style = placedStyle(p);
                  return (
                    <EventBlock
                      key={p.event.id}
                      event={p.event}
                      style={style}
                      oneLine={style.height < ONE_LINE}
                      tabbable={date === cursor}
                      dragging={drag.dragging?.id === p.event.id}
                      onActivate={onGoTo}
                      onDragStart={drag.start}
                      onDragEnd={drag.end}
                    />
                  );
                })}
                {folded.map((f) => (
                  <button
                    key={f.start}
                    type="button"
                    className="cal-folded"
                    style={{ ...blockTime(f.start, f.end), right: BLOCK_GAP, width: FOLD_WIDTH - BLOCK_GAP }}
                    tabIndex={date === cursor ? 0 : -1}
                    onClick={(e) => {
                      if (!dismissing.current) onOpenDay({ date, anchor: e.currentTarget });
                    }}
                  >
                    +{f.events.length}
                    <span className="sr-only"> more on {fullDay(date)}</span>
                  </button>
                ))}
                {now.date === date && <span className="cal-now" style={{ top: toPx(now.minutes) }} aria-hidden="true" />}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
