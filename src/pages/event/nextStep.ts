import type { EventDetail } from "../../../shared/api.ts";
import { ATTENTION_TONE, EVENT_TONE, type Tone, WARNING_TONE } from "../../ui/tones.ts";
import { hasNoResponse } from "../../../shared/domain.ts";

/** The one thing an event is waiting on. */
export type NextStep =
  | "send_request"
  | "add_email"
  | "change_date"
  | "await_reply"
  | "follow_up"
  | "reschedule"
  | "resolve_double_booking"
  | "assign_staff"
  | "ready"
  | "enter_results"
  | "restore";

export const NEXT_STEP_TONE: Record<NextStep, Tone> = {
  send_request: EVENT_TONE.unscheduled,
  add_email: WARNING_TONE,
  change_date: WARNING_TONE,
  await_reply: EVENT_TONE.requested,
  follow_up: EVENT_TONE.no_response,
  reschedule: EVENT_TONE.declined,
  resolve_double_booking: ATTENTION_TONE.double_booked,
  assign_staff: ATTENTION_TONE.no_staff,
  ready: EVENT_TONE.confirmed,
  enter_results: EVENT_TONE.needs_results,
  restore: EVENT_TONE.cancelled,
};

/** Assignments that overlap another of the same person's shifts. Past overlaps can't be fixed, so they don't count. */
export const doubleBooked = (e: EventDetail) => (e.date < e.today ? [] : e.assignments.filter((a) => a.conflicts.length > 0));

/** Null once the event is complete. */
export function nextStepOf(e: EventDetail): NextStep | null {
  const past = e.date < e.today;
  switch (e.status) {
    case "unscheduled":
      if (past) return "change_date";
      return e.location.contact_email ? "send_request" : "add_email";
    case "requested":
      if (past) return "change_date";
      if (hasNoResponse(e)) return "follow_up";
      return doubleBooked(e).length > 0 ? "resolve_double_booking" : "await_reply";
    case "declined":
      return "reschedule";
    case "confirmed":
      if (doubleBooked(e).length > 0) return "resolve_double_booking";
      return e.assignments.length === 0 ? "assign_staff" : "ready";
    case "needs_results":
      return "enter_results";
    case "complete":
      return null;
    case "cancelled":
      return "restore";
    default: {
      const exhaustive: never = e.status;
      return exhaustive;
    }
  }
}
