import type { CalendarEntry } from "../../../shared/api.ts";

const MILLISECONDS = /\.\d+/;
const utcSeconds = (iso: string) => iso.replace(MILLISECONDS, "");
const utcStamp = (iso: string) => utcSeconds(iso).replace(/[-:]/g, "");

/** Spaces as %20: Outlook shows the + that URLSearchParams would write. */
const withQuery = (base: string, params: Record<string, string>) =>
  `${base}?${Object.entries(params)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join("&")}`;

/** Opens Google Calendar with the event filled in, for the person to review and save. */
export const googleCalendarUrl = (entry: CalendarEntry) =>
  withQuery("https://calendar.google.com/calendar/render", {
    action: "TEMPLATE",
    text: entry.title,
    dates: `${utcStamp(entry.starts_at)}/${utcStamp(entry.ends_at)}`,
    details: entry.details,
    location: entry.location,
  });

export const outlookCalendarUrl = (entry: CalendarEntry) =>
  withQuery("https://outlook.live.com/calendar/0/deeplink/compose", {
    path: "/calendar/action/compose",
    rru: "addevent",
    subject: entry.title,
    startdt: utcSeconds(entry.starts_at),
    enddt: utcSeconds(entry.ends_at),
    body: entry.details,
    location: entry.location,
  });

export const icsUrl = (eventId: number) => `/api/events/${eventId}/calendar.ics`;
