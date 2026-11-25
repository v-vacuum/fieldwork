import type { EventSummary } from "../../../shared/api.ts";
import { addDays, addMonths, endOfMonth, endOfWeek, isIsoDate, monthWeeks, startOfMonth, startOfWeek } from "../../../shared/dates.ts";
import { type EventDisplayStatus, type EventStatus, eventDisplayStatus } from "../../../shared/domain.ts";
import type { Tone } from "../../ui/tones.ts";

export const CALENDAR_VIEWS = ["month", "week", "list"] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];
export const CALENDAR_VIEW_LABEL: Record<CalendarView, string> = { month: "Month", week: "Week", list: "List" };

/** Views that show a stretch of time rather than every event. */
export type PeriodView = Exclude<CalendarView, "list">;
export type Period = { from: string; to: string };

export const CALENDAR_PARAM = { view: "view", date: "on" } as const;

export function readView(params: URLSearchParams): CalendarView {
  const value = params.get(CALENDAR_PARAM.view);
  return CALENDAR_VIEWS.find((v) => v === value) ?? "month";
}

export function readDate(params: URLSearchParams, today: string) {
  const value = params.get(CALENDAR_PARAM.date);
  return value && isIsoDate(value) ? value : today;
}

const monthFmt = new Intl.DateTimeFormat("en-CA", { month: "long", year: "numeric", timeZone: "UTC" });
const spanFmt = new Intl.DateTimeFormat("en-CA", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const fullFmt = new Intl.DateTimeFormat("en-CA", { weekday: "long", month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });
const weekdayFmt = new Intl.DateTimeFormat("en-CA", { weekday: "short", timeZone: "UTC" });
const weekdayLongFmt = new Intl.DateTimeFormat("en-CA", { weekday: "long", timeZone: "UTC" });
const toUtc = (date: string) => new Date(`${date}T00:00:00Z`);

export const fullDay = (date: string) => fullFmt.format(toUtc(date));
export const weekdayShort = (date: string) => weekdayFmt.format(toUtc(date));
export const weekdayLong = (date: string) => weekdayLongFmt.format(toUtc(date));
export const dayNumber = (date: string) => Number(date.slice(8));
export const weekDays = (date: string) => Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(date), i));

export const periodOf = (view: PeriodView, date: string): Period =>
  view === "month" ? { from: startOfMonth(date), to: endOfMonth(date) } : { from: startOfWeek(date), to: endOfWeek(date) };

/** "November 2026", or "Nov 22 – 28, 2026" for a week. */
export function periodTitle(view: PeriodView, date: string) {
  if (view === "month") return monthFmt.format(toUtc(date));
  const { from, to } = periodOf(view, date);
  return spanFmt.formatRange(toUtc(from), toUtc(to));
}

/** Days drawn on screen: a month also shows the ends of its neighbours. */
export function visibleSpan(view: PeriodView, date: string): Period {
  if (view === "week") return periodOf(view, date);
  const weeks = monthWeeks(date);
  return { from: weeks[0][0], to: weeks[weeks.length - 1][6] };
}

export const shiftPeriod = (view: PeriodView, date: string, steps: number) => (view === "month" ? addMonths(date, steps) : addDays(date, 7 * steps));

/*
  Hue means campaign everywhere in the calendar; status is told by fill, outline and icon.
  Red is left out because it reads as a problem. The order keeps neighbouring campaigns far apart.
*/
const CAMPAIGN_HUES: readonly Tone[] = ["blue", "orange", "green", "violet", "amber", "teal"];
export const campaignTone = (campaignId: number): Tone => CAMPAIGN_HUES[(campaignId - 1) % CAMPAIGN_HUES.length];

/** How settled an event is, drawn as filled, outlined, dashed or struck through. */
export type Standing = "booked" | "awaiting" | "open" | "off";
const STANDING: Record<EventDisplayStatus, Standing> = {
  unscheduled: "open",
  requested: "awaiting",
  no_response: "awaiting",
  confirmed: "booked",
  declined: "off",
  needs_results: "booked",
  complete: "booked",
  cancelled: "off",
};
export const standingOf = (e: EventSummary) => STANDING[eventDisplayStatus(e)];

/** Statuses a drag may reschedule. The rest have happened, or were called off. */
const MOVABLE: ReadonlySet<EventStatus> = new Set(["unscheduled", "requested", "confirmed", "declined"]);
export const isMovable = (e: EventSummary) => MOVABLE.has(e.status);

const inOrder = (a: EventSummary, b: EventSummary) =>
  Number(a.status === "cancelled") - Number(b.status === "cancelled") || a.start_time.localeCompare(b.start_time) || a.id - b.id;

/** Each day's events in time order, cancelled ones last. */
export function byDay(events: readonly EventSummary[]): ReadonlyMap<string, EventSummary[]> {
  const days = new Map<string, EventSummary[]>();
  for (const e of events) {
    const list = days.get(e.date);
    if (list) list.push(e);
    else days.set(e.date, [e]);
  }
  for (const list of days.values()) list.sort(inOrder);
  return days;
}

export const isWithin = (date: string, { from, to }: Period) => date >= from && date <= to;

/** The matches a period leaves out, and the nearest one on each side. */
export function matchesOutside(events: readonly EventSummary[], period: Period) {
  const earlier = events.map((e) => e.date).filter((d) => d < period.from);
  const later = events.map((e) => e.date).filter((d) => d > period.to);
  return {
    earlier: { count: earlier.length, date: earlier.sort().at(-1) ?? null },
    later: { count: later.length, date: later.sort().at(0) ?? null },
  };
}
export type OutsideMatches = ReturnType<typeof matchesOutside>;

export const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const toTime = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** `besideFold` leaves room at the end of the day for a folded strip. */
export type Placed = { event: EventSummary; column: number; columns: number; besideFold: boolean };
/** Overlapping events that don't fit side by side, folded into one strip. */
export type Folded = { events: EventSummary[]; start: string; end: string };

/** With more than this side by side, a block is too narrow to read. */
const MAX_COLUMNS = 3;

type Cluster = { items: { event: EventSummary; column: number }[]; columnEnds: string[]; end: string };

/** Lays a day's events out side by side wherever their times overlap. */
export function layoutDay(events: readonly EventSummary[]): { placed: Placed[]; folded: Folded[] } {
  const sorted = [...events].sort(
    (a, b) => a.start_time.localeCompare(b.start_time) || b.end_time.localeCompare(a.end_time) || a.id - b.id,
  );
  const clusters: Cluster[] = [];
  for (const event of sorted) {
    let cluster = clusters.at(-1);
    if (!cluster || event.start_time >= cluster.end) {
      cluster = { items: [], columnEnds: [], end: event.end_time };
      clusters.push(cluster);
    }
    const free = cluster.columnEnds.findIndex((end) => end <= event.start_time);
    const column = free >= 0 ? free : cluster.columnEnds.length;
    cluster.columnEnds[column] = event.end_time;
    cluster.items.push({ event, column });
    if (event.end_time > cluster.end) cluster.end = event.end_time;
  }

  const placed: Placed[] = [];
  const folded: Folded[] = [];
  for (const { items, columnEnds } of clusters) {
    const besideFold = columnEnds.length > MAX_COLUMNS;
    const columns = besideFold ? MAX_COLUMNS - 1 : columnEnds.length;
    for (const { event, column } of items) if (column < columns) placed.push({ event, column, columns, besideFold });
    if (!besideFold) continue;
    const hidden = items.filter((i) => i.column >= columns).map((i) => i.event);
    const ends = hidden.map((e) => e.end_time).sort();
    folded.push({ events: hidden, start: hidden[0].start_time, end: ends[ends.length - 1] });
  }
  return { placed, folded };
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
