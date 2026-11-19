import { randomBytes } from "node:crypto";
import { one, query } from "./db.ts";

export const APP_URL = process.env.APP_URL ?? `http://localhost:${process.env.PORT ?? 3000}`;

export const EMAIL_KINDS = ["booking_request", "reminder", "cancellation"] as const;
export type EmailKind = (typeof EMAIL_KINDS)[number];

type EventContext = {
  id: number;
  status: string;
  date: string;
  start_time: string;
  end_time: string;
  response_token: string | null;
  starts_utc: Date;
  ends_utc: Date;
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
       to_char(e.end_time, 'HH24:MI') as end_time, e.response_token,
       (e.date + e.start_time) at time zone a.timezone as starts_utc,
       (e.date + e.end_time) at time zone a.timezone as ends_utc,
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
const icsText = (s: string) => s.replace(/[\\;,]/g, (m) => `\\${m}`).replace(/\n/g, "\\n");

export function buildIcs(ctx: EventContext, method: "REQUEST" | "CANCEL" | "PUBLISH") {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Fieldwork//EN",
    `METHOD:${method}`,
    "BEGIN:VEVENT",
    `UID:event-${ctx.id}@fieldwork`,
    `DTSTAMP:${icsDate(new Date())}`,
    `DTSTART:${icsDate(ctx.starts_utc)}`,
    `DTEND:${icsDate(ctx.ends_utc)}`,
    `SUMMARY:${icsText(`${ctx.client_name} activation — ${ctx.location_name}`)}`,
    `LOCATION:${icsText([ctx.location_name, ctx.address, ctx.city].filter(Boolean).join(", "))}`,
    `DESCRIPTION:${icsText(`${ctx.campaign_name}, run by ${ctx.agency_name}.`)}`,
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
${row("Agency", ctx.agency_name)}${row("Brand", ctx.client_name)}${row("Date", ctx.date)}${row("Time", `${ctx.start_time}–${ctx.end_time}`)}${row("Location", [ctx.location_name, ctx.address, ctx.city].filter(Boolean).join(", "))}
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
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM ?? "Fieldwork <onboarding@resend.dev>",
        to: [to],
        subject,
        html,
        attachments: [{ filename: "invite.ics", content: Buffer.from(ics).toString("base64") }],
      }),
    });
    via = res.ok ? "resend" : `resend failed (${res.status})`;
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
       confirmed_at = null, decline_reason = null, reminder_sent_at = null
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
    `Booking request: ${ctx.client_name} at ${ctx.location_name} on ${ctx.date}`,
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
  await query("update events set reminder_sent_at = now() where id = $1", [eventId]);
}

export async function sendCancellation(eventId: number) {
  const ctx = (await eventContext(eventId))!;
  await deliver(
    eventId,
    "cancellation",
    ctx.contact_email,
    `Cancelled: ${ctx.client_name} activation at ${ctx.location_name} on ${ctx.date}`,
    layout(ctx, "This activation has been cancelled. Sorry for any inconvenience."),
    buildIcs(ctx, "CANCEL"),
  );
}

/** Sends tomorrow's reminders for confirmed events once. */
export async function sendDueReminders() {
  const due = await query<{ id: number }>(
    `select e.id from events e cross join agency a
     where e.status = 'confirmed' and e.reminder_sent_at is null
       and e.date = ((now() at time zone a.timezone)::date + 1)`,
  );
  for (const e of due) await sendReminder(e.id);
}
