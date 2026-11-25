import { randomBytes } from "node:crypto";
import type { CalendarEntry, EmailKind } from "../shared/api.ts";
import { day, dayYear } from "../shared/format.ts";
import { one, query } from "./db.ts";

export const APP_URL =
  process.env.APP_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : `http://localhost:${process.env.PORT ?? 3000}`);

type EventContext = {
  id: number;
  status: string;
  date: string;
  start_time: string;
  end_time: string;
  response_token: string | null;
  ics_sequence: number;
  meet_url: string | null;
  starts_utc: Date;
  ends_utc: Date;
  timezone: string;
  location_name: string;
  address: string;
  city: string;
  contact_name: string;
  contact_email: string;
  campaign_name: string;
  client_name: string;
  agency_name: string;
  reply_email: string;
};

export async function eventContext(eventId: number) {
  return one<EventContext>(
    `select e.id, e.status, to_char(e.date, 'YYYY-MM-DD') as date, to_char(e.start_time, 'HH24:MI') as start_time,
       to_char(e.end_time, 'HH24:MI') as end_time, e.response_token, e.ics_sequence, e.meet_url,
       (e.date + e.start_time) at time zone a.timezone as starts_utc,
       (e.date + e.end_time) at time zone a.timezone as ends_utc, a.timezone,
       l.name as location_name, l.address, l.city, l.contact_name, l.contact_email,
       c.name as campaign_name, cl.name as client_name, a.name as agency_name, a.reply_email
     from events e
     join locations l on l.id = e.location_id
     join campaigns c on c.id = e.campaign_id
     join clients cl on cl.id = c.client_id
     cross join agency a
     where e.id = $1`,
    [eventId],
  );
}

const icsDate = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const icsText = (s: string) => s.replace(/[\\;,]/g, (m) => `\\${m}`).replace(/\r\n|[\r\n]/g, "\\n");
/** Parameter values have no escapes: they're quoted, and quotes and control characters can't appear in them. */
const icsParam = (s: string) => `"${s.replace(/"/g, "'").replace(/\p{Cc}+/gu, " ")}"`;
const icsMailto = (address: string) => `mailto:${address.replace(/[\s\p{Cc}]/gu, "")}`;

export function calendarEntry(ctx: EventContext): CalendarEntry {
  return {
    title: `${ctx.client_name} activation — ${ctx.location_name}`,
    location: [ctx.location_name, ctx.address, ctx.city].filter(Boolean).join(", "),
    details: [`${ctx.campaign_name}, run by ${ctx.agency_name}.`, ctx.meet_url && `Google Meet: ${ctx.meet_url}`].filter(Boolean).join("\n"),
    starts_at: ctx.starts_utc.toISOString(),
    ends_at: ctx.ends_utc.toISOString(),
    time_zone: ctx.timezone,
  };
}

export function buildIcs(ctx: EventContext, method: "REQUEST" | "CANCEL" | "PUBLISH") {
  const entry = calendarEntry(ctx);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Fieldwork//EN",
    `METHOD:${method}`,
    "BEGIN:VEVENT",
    `UID:event-${ctx.id}@fieldwork`,
    `SEQUENCE:${ctx.ics_sequence}`,
    `DTSTAMP:${icsDate(new Date())}`,
    ...(ctx.reply_email ? [`ORGANIZER;CN=${icsParam(ctx.agency_name)}:${icsMailto(ctx.reply_email)}`] : []),
    ...(ctx.contact_email ? [`ATTENDEE;CN=${icsParam(ctx.contact_name || ctx.location_name)};RSVP=FALSE:${icsMailto(ctx.contact_email)}`] : []),
    `DTSTART:${icsDate(ctx.starts_utc)}`,
    `DTEND:${icsDate(ctx.ends_utc)}`,
    `SUMMARY:${icsText(entry.title)}`,
    `LOCATION:${icsText(entry.location)}`,
    `DESCRIPTION:${icsText(entry.details)}`,
    ...(ctx.meet_url ? [`CONFERENCE;VALUE=URI;FEATURE=AUDIO,VIDEO;LABEL=Google Meet:${ctx.meet_url}`, `X-GOOGLE-CONFERENCE:${ctx.meet_url}`] : []),
    method === "CANCEL" ? "STATUS:CANCELLED" : "STATUS:CONFIRMED",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

function layout(ctx: EventContext, intro: string, actions = "") {
  const row = (k: string, v: string) =>
    `<tr><td style="padding:4px 16px 4px 0;color:#666">${k}</td><td style="padding:4px 0">${escapeHtml(v)}</td></tr>`;
  return `<div style="font-family:system-ui,sans-serif;font-size:14px;color:#111;max-width:520px">
<p>Hi ${escapeHtml(ctx.contact_name || ctx.location_name)},</p>
<p>${intro}</p>
<table style="border-collapse:collapse;margin:16px 0">
${row("Agency", ctx.agency_name)}${row("Brand", ctx.client_name)}${row("Date", dayYear(ctx.date))}${row("Time", `${ctx.start_time}–${ctx.end_time}`)}${row("Location", [ctx.location_name, ctx.address, ctx.city].filter(Boolean).join(", "))}
</table>
${actions}
<p style="color:#666">${escapeHtml(ctx.agency_name)}${ctx.reply_email ? ` · ${escapeHtml(ctx.reply_email)}` : ""}</p>
</div>`;
}

const button = (href: string, label: string) =>
  `<a href="${href}" style="display:inline-block;padding:8px 16px;margin-right:8px;border:1px solid #111;border-radius:4px;color:#111;text-decoration:none">${label}</a>`;

async function deliver(eventId: number, kind: EmailKind, to: string, subject: string, html: string, ics: string) {
  let via = "outbox";
  if (process.env.RESEND_API_KEY && to) {
    via = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM ?? "Fieldwork <onboarding@resend.dev>",
        to: [to],
        subject,
        html,
        attachments: [{ filename: "invite.ics", content: Buffer.from(ics).toString("base64") }],
      }),
    }).then(
      (res) => (res.ok ? "resend" : `resend failed (${res.status})`),
      () => "resend failed (network)",
    );
  }
  await query(
    "insert into emails (event_id, kind, to_address, subject, html, ics, delivered_via) values ($1, $2, $3, $4, $5, $6, $7)",
    [eventId, kind, to, subject, html, ics, via],
  );
}

/** Issues a fresh response token, marks the event requested and emails the location contact. */
export async function sendBookingRequest(eventId: number) {
  const token = randomBytes(24).toString("base64url");
  await query(
    `update events set status = 'requested', response_token = $2, requested_at = now(), responded_at = null,
       confirmed_at = null, decline_reason = null, reminder_sent_at = null, ics_sequence = ics_sequence + 1
     where id = $1`,
    [eventId, token],
  );
  const ctx = (await eventContext(eventId))!;
  const link = `${APP_URL}/respond/${token}`;
  const html = layout(
    ctx,
    `${escapeHtml(ctx.agency_name)} would like to run a ${escapeHtml(ctx.client_name)} activation at your location. Can you host it?`,
    `<p>${button(`${link}?answer=confirm`, "Confirm")}${button(`${link}?answer=decline`, "Decline")}</p>
<p style="color:#666">A calendar invite is attached.</p>`,
  );
  await deliver(
    eventId,
    "booking_request",
    ctx.contact_email,
    `Booking request: ${ctx.client_name} at ${ctx.location_name} on ${day(ctx.date)}`,
    html,
    buildIcs(ctx, "REQUEST"),
  );
}

export async function sendReminder(eventId: number) {
  const ctx = (await eventContext(eventId))!;
  await deliver(
    eventId,
    "reminder",
    ctx.contact_email,
    `Reminder: ${ctx.client_name} activation tomorrow at ${ctx.location_name}`,
    layout(ctx, "A reminder that our activation at your location is tomorrow."),
    buildIcs(ctx, "REQUEST"),
  );
}

/** Pass a context captured before an update to notify the previous location of a moved event. */
export async function sendCancellation(eventId: number, before?: EventContext) {
  await query("update events set ics_sequence = ics_sequence + 1 where id = $1", [eventId]);
  const ctx = before ? { ...before, ics_sequence: before.ics_sequence + 1 } : (await eventContext(eventId))!;
  await deliver(
    eventId,
    "cancellation",
    ctx.contact_email,
    `Cancelled: ${ctx.client_name} activation at ${ctx.location_name} on ${day(ctx.date)}`,
    layout(ctx, "This activation has been cancelled. Sorry for any inconvenience."),
    buildIcs(ctx, "CANCEL"),
  );
}

/** Sends tomorrow's reminders for confirmed events once. Rows are claimed first so overlapping runs can't double-send. */
export async function sendDueReminders() {
  const due = await query<{ id: number }>(
    `update events e set reminder_sent_at = now() from agency a
     where e.status = 'confirmed' and e.reminder_sent_at is null
       and e.date = ((now() at time zone a.timezone)::date + 1)
     returning e.id`,
  );
  for (const e of due) await sendReminder(e.id);
}
