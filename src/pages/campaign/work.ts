import type { CampaignDetail, EventSummary } from "../../../shared/api.ts";
import {
  BOOKABLE_STATUSES,
  type EventDisplayStatus,
  type EventStatus,
  eventDisplayStatus,
  hasNoResponse,
  isLive,
  NO_RESPONSE_DAYS,
} from "../../../shared/domain.ts";
import { day } from "../../format.ts";
import { EVENT_TONE, type Tone, WARNING_TONE } from "../../ui/tones.ts";

export const STEP_IDS = ["events", "booking", "staffing", "results", "report"] as const;
export type StepId = (typeof STEP_IDS)[number];

export const STEP_LABEL: Record<StepId, string> = {
  events: "Add events",
  booking: "Book stores",
  staffing: "Staff events",
  results: "Enter results",
  report: "Report",
};

/**
 * "work" has something to do now. "partial" is under way with nothing to do, like waiting on
 * replies or on events to happen.
 */
export type StepState = "done" | "work" | "partial" | "todo";

/** Where a task takes you. A filter shows the events concerned; a single event opens in its panel. */
export type Target =
  | { kind: "add" }
  | { kind: "book"; eventIds: number[] }
  | { kind: "event"; id: number }
  | { kind: "filter"; search: string }
  | { kind: "page"; to: string };

/** In the order the work happens, which breaks ties between tasks due the same day. */
const TASK_IDS = ["request", "no_response", "declined", "no_staff", "results", "missed", "add_events", "inventory", "report"] as const;
export type TaskId = (typeof TASK_IDS)[number];

export type Task = {
  id: TaskId;
  step: StepId | null;
  title: string;
  /** The store and date concerned, or the first date when there are several. */
  note: string | null;
  action: string;
  target: Target;
  tone: Tone;
  /** How many events it covers. */
  count: number;
  /** The earliest date concerned. */
  date: string | null;
};

export type Step = {
  id: StepId;
  state: StepState;
  /** Events with something to do in this step. */
  count: number;
  /** How far along the step is, like "24 of 30". */
  progress: string;
  /** Search params showing the step's events, or the report. */
  search: string;
  /** Direct page destination (e.g. Close-out grid) when not filtering the events table. */
  to?: string;
  /** Short cue showing what clicking this step does. */
  actionLabel: string;
};

export type CampaignWork = {
  steps: Step[];
  /** Most pressing first: by the earliest upcoming date, then work on events already past. */
  tasks: Task[];
  /** The next event still to happen. */
  nextEvent: EventSummary | null;
  /** Recent requests nobody has answered yet. */
  awaitingReply: number;
  /** Every event is complete and the campaign is closed. */
  finished: boolean;
};

/** Search params of the campaign's event filters. */
export const STAFF_FILTER_KEY = "staff";
export const STAFF_FILTER = { none: "none", assigned: "assigned" } as const;

function eventsSearch(filters: { status: readonly EventDisplayStatus[]; staff?: string; to?: string }) {
  const params = new URLSearchParams({ status: filters.status.join(",") });
  if (filters.staff) params.set(STAFF_FILTER_KEY, filters.staff);
  if (filters.to) params.set("to", filters.to);
  return `?${params}`;
}

/** What "Book stores" covers, including requests that have gone quiet. */
const UNBOOKED: readonly EventDisplayStatus[] = ["unscheduled", "requested", "no_response", "declined"];

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** A booking request can still go out: the store hasn't confirmed and the date hasn't passed. */
export const canRequest = (e: EventSummary, today: string) => BOOKABLE_STATUSES.includes(e.status) && e.date >= today;

/** Unscheduled future/today events ready for their first booking request. */
export const unscheduledRequestable = (c: CampaignDetail, today: string) =>
  c.events.filter((e) => e.status === "unscheduled" && canRequest(e, today));

const needsStaff = (e: EventSummary) => e.status === "confirmed" && e.metrics.staffCount === 0;

/** What's done and what's left on a campaign, derived from its events. */
export function campaignWork(c: CampaignDetail, today: string): CampaignWork {
  const live = c.events.filter((e) => isLive(e.status)).sort((a, b) => `${a.date}${a.start_time}`.localeCompare(`${b.date}${b.start_time}`));
  const having = (status: EventStatus) => live.filter((e) => e.status === status);
  const unbooked = live.filter((e) => BOOKABLE_STATUSES.includes(e.status));
  const requestable = unbooked.filter((e) => canRequest(e, today));

  const unscheduled = requestable.filter((e) => e.status === "unscheduled");
  const noResponse = requestable.filter((e) => hasNoResponse(e));
  const declined = requestable.filter((e) => e.status === "declined");
  const awaiting = requestable.filter((e) => eventDisplayStatus(e) === "requested");
  const missed = unbooked.filter((e) => e.date < today);
  const unstaffed = live.filter(needsStaff);
  const needsResults = having("needs_results");
  const complete = having("complete");
  const confirmed = having("confirmed");
  const booked = live.length - unbooked.length;
  const staffed = live.filter((e) => !BOOKABLE_STATUSES.includes(e.status) && e.metrics.staffCount > 0).length;
  const closed = c.status === "completed";
  const allComplete = live.length > 0 && complete.length === live.length;
  const missing = Math.max(0, c.planned_event_count - live.length);

  const describe = (events: EventSummary[], many: (date: string) => string) =>
    events.length === 1 ? `${events[0].location_name}, ${day(events[0].date)}` : many(day(events[0].date));
  const first = (date: string) => `First one ${date}`;
  const oldest = (date: string) => `Oldest ${date}`;
  /** One event opens directly; several are listed. */
  const show = (events: EventSummary[], search: string): Target => (events.length === 1 ? { kind: "event", id: events[0].id } : { kind: "filter", search });

  const tasks: Task[] = [];
  const add = (
    id: TaskId,
    step: StepId | null,
    events: EventSummary[],
    rest: Pick<Task, "title" | "action" | "target" | "tone"> & { note?: string; date?: string | null },
  ) => tasks.push({ id, step, count: events.length, date: events[0]?.date ?? null, note: null, ...rest });

  if (unscheduled.length > 0) {
    add("request", "booking", unscheduled, {
      title: `${plural(unscheduled.length, "event")} not requested yet`,
      note: describe(unscheduled, first),
      action: `Send ${plural(unscheduled.length, "request")}`,
      target: { kind: "book", eventIds: unscheduled.map((e) => e.id) },
      tone: EVENT_TONE.unscheduled,
    });
  }
  if (noResponse.length > 0) {
    add("no_response", "booking", noResponse, {
      title: `${plural(noResponse.length, "request")} unanswered after ${NO_RESPONSE_DAYS} days`,
      note: describe(noResponse, first),
      action: "Follow up",
      target: show(noResponse, eventsSearch({ status: ["no_response"] })),
      tone: EVENT_TONE.no_response,
    });
  }
  if (declined.length > 0) {
    add("declined", "booking", declined, {
      title: `${plural(declined.length, "event")} declined`,
      note: describe(declined, first),
      action: "Rebook",
      target: show(declined, eventsSearch({ status: ["declined"] })),
      tone: EVENT_TONE.declined,
    });
  }
  if (unstaffed.length > 0) {
    add("no_staff", "staffing", unstaffed, {
      title: `${plural(unstaffed.length, "confirmed event")} without staff`,
      note: describe(unstaffed, first),
      action: "Assign staff",
      target: show(unstaffed, eventsSearch({ status: ["confirmed"], staff: STAFF_FILTER.none })),
      tone: WARNING_TONE,
    });
  }
  if (needsResults.length > 0) {
    add("results", "results", needsResults, {
      title: `${plural(needsResults.length, "event")} ${needsResults.length === 1 ? "needs" : "need"} results`,
      note: describe(needsResults, oldest),
      action: "Enter results",
      target: { kind: "page", to: `/close-out?campaign=${c.id}` },
      tone: EVENT_TONE.needs_results,
    });
  }
  if (missed.length > 0) {
    add("missed", "booking", missed, {
      title: `${plural(missed.length, "event")} passed without a booking`,
      note: describe(missed, oldest),
      action: "Reschedule",
      target: show(missed, eventsSearch({ status: UNBOOKED, to: missed[missed.length - 1].date })),
      tone: EVENT_TONE.declined,
    });
  }
  if (live.length === 0 || (missing > 0 && !closed)) {
    add("add_events", "events", [], {
      title: c.events.length === 0 ? "No events yet" : live.length === 0 ? "Every event is cancelled" : `${live.length} of ${c.planned_event_count} planned events added`,
      action: "Add events",
      target: { kind: "add" },
      tone: EVENT_TONE.unscheduled,
    });
  }

  // Optional pre-event inventory reminder (kept lower priority via date: null so it never blocks booking/staffing).
  const upcomingConfirmed = confirmed.filter((e) => e.date >= today);
  if (upcomingConfirmed.length > 0 && !closed) {
    if (c.items.length === 0) {
      add("inventory", null, [], {
        title: "No inventory items set up yet",
        note: "Optional — track quantities sent before events start",
        action: "Set up inventory",
        target: { kind: "page", to: `/campaigns/${c.id}?tab=inventory` },
        tone: EVENT_TONE.unscheduled,
        date: null,
      });
    } else {
      const sentByEvent = new Set(c.records.filter((r) => r.quantity_sent > 0).map((r) => r.event_id));
      const unstocked = upcomingConfirmed.filter((e) => !sentByEvent.has(e.id));
      if (unstocked.length > 0) {
        add("inventory", null, unstocked, {
          title: `${plural(unstocked.length, "upcoming event")} without inventory sent`,
          note: describe(unstocked, first),
          action: "Log inventory",
          target: { kind: "page", to: `/campaigns/${c.id}?tab=inventory` },
          tone: EVENT_TONE.unscheduled,
          date: null,
        });
      }
    }
  }

  if (allComplete && !closed) {
    add("report", "report", [], {
      title: "Every event is complete",
      action: "Open report",
      target: { kind: "page", to: `/campaigns/${c.id}?tab=report` },
      tone: EVENT_TONE.complete,
    });
  }

  const isPast = (t: Task) => t.date == null || t.date < today;
  tasks.sort((a, b) => {
    if (isPast(a) !== isPast(b)) return isPast(a) ? 1 : -1;
    const byDate = isPast(a) ? 0 : a.date!.localeCompare(b.date!);
    return byDate || TASK_IDS.indexOf(a.id) - TASK_IDS.indexOf(b.id);
  });

  const countFor = (step: StepId) => tasks.filter((t) => t.step === step).reduce((sum, t) => sum + t.count, 0);
  /** Work beats everything, and a step is only done once all of its events are. */
  const step = (id: StepId, n: number, search: string, extra?: { to?: string; actionLabel?: string }): Step => {
    const count = countFor(id);
    const state = count > 0 ? "work" : live.length > 0 && n === live.length ? "done" : n > 0 ? "partial" : "todo";
    const actionLabel = extra?.actionLabel ?? (count > 0 ? `${count} to do` : n > 0 ? "Filter" : "View");
    return { id, state, count, progress: live.length > 0 ? `${n} of ${live.length}` : "", search, to: extra?.to, actionLabel };
  };
  const eventsDone = live.length > 0 && missing === 0;
  const steps: Step[] = [
    {
      id: "events",
      state: eventsDone ? "done" : closed && live.length > 0 ? "partial" : "work",
      count: missing,
      progress: c.planned_event_count > 0 ? `${live.length} of ${c.planned_event_count}` : live.length > 0 ? String(live.length) : "",
      search: "?",
      actionLabel: missing > 0 ? `${missing} left` : "View all",
    },
    step("booking", booked, unbooked.length > 0 ? eventsSearch({ status: UNBOOKED }) : "?"),
    step(
      "staffing",
      staffed,
      unstaffed.length > 0 ? eventsSearch({ status: ["confirmed"], staff: STAFF_FILTER.none }) : confirmed.length > 0 ? eventsSearch({ status: ["confirmed"] }) : "?",
    ),
    step("results", complete.length, complete.length > 0 ? eventsSearch({ status: ["complete"] }) : "?", {
      to: needsResults.length > 0 ? `/close-out?campaign=${c.id}` : undefined,
      actionLabel: needsResults.length > 0 ? `Close-out (${needsResults.length})` : complete.length > 0 ? "View complete" : "View",
    }),
    {
      id: "report",
      state: allComplete ? (closed ? "done" : "work") : complete.length > 0 ? "partial" : "todo",
      count: 0,
      progress: allComplete ? (closed ? "Campaign completed" : "Ready") : complete.length > 0 ? "Results so far" : "",
      search: "?tab=report",
      actionLabel: allComplete ? "Open report" : complete.length > 0 ? "Preview" : "Open",
    },
  ];

  return {
    steps,
    tasks,
    nextEvent: live.find((e) => e.date >= today && e.status !== "complete") ?? null,
    awaitingReply: awaiting.length,
    finished: allComplete && closed,
  };
}
