import { Router } from "express";
import { z } from "zod";
import type { BookingResponse, CloseOutRow, EmailRecord, EventDetail, EventRow } from "../../shared/api.ts";
import {
  BOOKABLE_STATUSES,
  BOOKED_STATUSES,
  EVENT_STATUSES,
  EXPENSE_CATEGORIES,
  type EventStatus,
  type ExpenseCategory,
  GOAL_LABEL,
  type PrimaryGoal,
  RESULT_STATUSES,
} from "../../shared/domain.ts";
import { parseMeetUrl } from "../../shared/meet.ts";
import { execute, one, query, tx } from "../db.ts";
import { buildIcs, calendarEntry, eventContext, sendBookingRequest, sendCancellation } from "../email.ts";
import { HttpError, clockTime, count, id, isoDate, amount, notFound, parse } from "../http.ts";
import { agencyToday, loadSnapshot, staffConflicts } from "../metrics.ts";

type Snapshot = Awaited<ReturnType<typeof loadSnapshot>>;

export const events = Router();

const eventFilter = z.object({
  status: z.enum(EVENT_STATUSES).optional(),
  campaign: id.optional(),
  client: id.optional(),
  location: id.optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});

function filterEvents(snap: Snapshot, q: z.infer<typeof eventFilter>) {
  return snap.events.filter(
    (e) =>
      (!q.status || e.status === q.status) &&
      (!q.campaign || e.campaign_id === q.campaign) &&
      (!q.client || snap.campaignById.get(e.campaign_id)!.client_id === q.client) &&
      (!q.location || e.location_id === q.location) &&
      (!q.from || e.date >= q.from) &&
      (!q.to || e.date <= q.to),
  );
}

function eventInventory(snap: Snapshot, e: EventRow) {
  const records = snap.recordsByEvent.get(e.id) ?? [];
  return (snap.itemsByCampaign.get(e.campaign_id) ?? []).map((item) => {
    const r = records.find((x) => x.item_id === item.id);
    return {
      event_id: e.id,
      item_id: item.id,
      item_name: item.name,
      quantity_sent: r?.quantity_sent ?? 0,
      quantity_left: r?.quantity_left ?? null,
    };
  });
}

events.get("/events", async (req, res) => {
  const q = parse(eventFilter, req.query);
  const snap = await loadSnapshot();
  res.json(filterEvents(snap, q).map(snap.summarizeEvent));
});

/** Rows for the close-out grid: everything editable at close-out for each event needing results. */
events.get("/close-out", async (req, res) => {
  const q = parse(eventFilter.omit({ status: true }), req.query);
  const snap = await loadSnapshot();
  const rows: CloseOutRow[] = filterEvents(snap, { ...q, status: "needs_results" })
    .map((e) => {
      const expenses = Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c, 0])) as Record<ExpenseCategory, number>;
      for (const x of snap.expensesByEvent.get(e.id) ?? []) expenses[x.category] += x.amount;
      return {
        ...snap.summarizeEvent(e),
        assignments: (snap.assignmentsByEvent.get(e.id) ?? []).map((a) => ({
          id: a.id,
          staff_name: snap.staffById.get(a.staff_id)!.name,
          scheduled_hours: a.scheduled_hours,
          actual_hours: a.actual_hours,
        })),
        items: eventInventory(snap, e),
        expenses,
      };
    });
  res.json(rows);
});

events.get("/events/:id", async (req, res) => {
  const eid = parse(id, req.params.id);
  const snap = await loadSnapshot();
  const e = snap.eventById.get(eid);
  if (!e) throw notFound("Event");
  const campaign = snap.campaignById.get(e.campaign_id)!;
  const items = snap.itemsByCampaign.get(e.campaign_id) ?? [];
  const ctx = await eventContext(eid);
  if (!ctx) throw notFound("Event");
  const detail: EventDetail = {
    ...snap.summarizeEvent(e),
    today: snap.today,
    meet_url: ctx.meet_url,
    calendar: calendarEntry(ctx),
    location: snap.locationById.get(e.location_id)!,
    campaign,
    client: snap.clientById.get(campaign.client_id)!,
    assignments: (snap.assignmentsByEvent.get(eid) ?? []).map((a) => {
      const s = snap.staffById.get(a.staff_id)!;
      return { ...a, staff_name: s.name, hourly_rate: s.hourly_rate, conflicts: staffConflicts(snap, a) };
    }),
    items,
    inventory: eventInventory(snap, e),
    expenses: snap.expensesByEvent.get(eid) ?? [],
    emails: await query<EmailRecord>(
      "select id, event_id, kind, to_address, subject, html, delivered_via, sent_at from emails where event_id = $1 order by sent_at desc",
      [eid],
    ),
  };
  res.json(detail);
});

const meetUrl = z.string().transform((text, check) => {
  const url = parseMeetUrl(text);
  if (url === null) check.addIssue("Enter a link like https://meet.google.com/abc-defg-hij");
  return url;
});

events.patch("/events/:id", async (req, res) => {
  const eid = parse(id, req.params.id);
  const body = parse(
    z
      .object({
        location_id: id,
        date: isoDate,
        start_time: clockTime,
        end_time: clockTime,
        cost_budget: amount,
        notes: z.string(),
        meet_url: meetUrl.nullable(),
      })
      .partial()
      .strict(),
    req.body,
  );
  const before = await one<{ status: EventStatus; location_id: number; date: string; start_time: string; end_time: string; meet_url: string | null }>(
    "select status, location_id, date, to_char(start_time, 'HH24:MI') as start_time, to_char(end_time, 'HH24:MI') as end_time, meet_url from events where id = $1",
    [eid],
  );
  if (!before) throw notFound("Event");
  const start = body.start_time ?? before.start_time;
  const end = body.end_time ?? before.end_time;
  if (end <= start) throw new HttpError(400, "End time must be after start time.");
  const moved = body.location_id != null && body.location_id !== before.location_id;
  const rescheduled =
    moved ||
    (body.date != null && body.date !== before.date) ||
    (body.start_time != null && body.start_time !== before.start_time) ||
    (body.end_time != null && body.end_time !== before.end_time);
  const rebook = rescheduled && BOOKED_STATUSES.includes(before.status);
  const today = await agencyToday();
  if (rebook && (body.date ?? before.date) < today) {
    throw new HttpError(400, "Booked events can only move to a date that hasn't passed.");
  }
  const oldContext = moved && (before.status === "requested" || before.status === "confirmed") ? await eventContext(eid) : undefined;
  const keys = Object.keys(body) as (keyof typeof body)[];
  if (keys.length > 0) {
    await query(`update events set ${keys.map((k, i) => `${k} = $${i + 2}`).join(", ")} where id = $1`, [
      eid,
      ...keys.map((k) => body[k]),
    ]);
  }
  if (body.meet_url !== undefined && body.meet_url !== before.meet_url) {
    // A higher sequence makes calendars that already hold the event take the new copy.
    await query("update events set ics_sequence = ics_sequence + 1 where id = $1", [eid]);
  }
  if (before.status === "needs_results" && rescheduled && (body.date ?? before.date) >= today) {
    await query("update events set status = 'confirmed' where id = $1", [eid]);
  }
  if (oldContext) await sendCancellation(eid, oldContext);
  if (rebook) await sendBookingRequest(eid);
  res.json({ ok: true, rebooked: rebook });
});

events.post("/events/:id/request", async (req, res) => {
  const eid = parse(id, req.params.id);
  const e = await one<{ status: EventStatus; date: string }>("select status, date from events where id = $1", [eid]);
  if (!e) throw notFound("Event");
  if (!BOOKABLE_STATUSES.includes(e.status)) throw new HttpError(409, "This event can't be sent a booking request.");
  if (e.date < (await agencyToday())) throw new HttpError(400, "This event's date has passed. Change the date first.");
  await sendBookingRequest(eid);
  res.json({ ok: true });
});

events.post("/events/:id/confirm", async (req, res) => {
  const eid = parse(id, req.params.id);
  const changed = await execute(
    `update events set status = 'confirmed', confirmed_at = now(), responded_at = now(),
       requested_at = coalesce(requested_at, now()), decline_reason = null
     where id = $1 and status = any($2)`,
    [eid, BOOKABLE_STATUSES],
  );
  if (changed === 0) throw new HttpError(409, "This event can't be marked confirmed.");
  res.json({ ok: true });
});

events.post("/events/:id/cancel", async (req, res) => {
  const eid = parse(id, req.params.id);
  const e = await one<{ status: EventStatus }>("select status from events where id = $1", [eid]);
  if (!e) throw notFound("Event");
  if (e.status === "complete") throw new HttpError(400, "Completed events can't be cancelled.");
  await query("update events set status = 'cancelled', response_token = null where id = $1", [eid]);
  if (e.status === "requested" || e.status === "confirmed") await sendCancellation(eid);
  res.json({ ok: true });
});

events.post("/events/:id/restore", async (req, res) => {
  const eid = parse(id, req.params.id);
  const changed = await execute(
    `update events set status = 'unscheduled', requested_at = null, confirmed_at = null, responded_at = null,
       decline_reason = null where id = $1 and status = 'cancelled'`,
    [eid],
  );
  if (changed === 0) throw new HttpError(409, "Only cancelled events can be restored.");
  res.json({ ok: true });
});

events.get("/events/:id/calendar.ics", async (req, res) => {
  const ctx = await eventContext(parse(id, req.params.id));
  if (!ctx) throw notFound("Event");
  res.setHeader("Content-Type", "text/calendar; charset=utf-8");
  const slug = `${ctx.location_name}-${ctx.date}`.replace(/[^\w-]+/g, "-").toLowerCase();
  res.setHeader("Content-Disposition", `attachment; filename="${slug}.ics"`);
  res.send(buildIcs(ctx, "PUBLISH"));
});

events.post("/events/:id/assignments", async (req, res) => {
  const eid = parse(id, req.params.id);
  const body = parse(z.object({ staff_id: id, scheduled_hours: amount }), req.body);
  const row = await one<{ id: number }>(
    `insert into assignments (event_id, staff_id, scheduled_hours) values ($1, $2, $3)
     on conflict (event_id, staff_id) do update set scheduled_hours = excluded.scheduled_hours returning id`,
    [eid, body.staff_id, body.scheduled_hours],
  );
  res.status(201).json(row);
});

events.patch("/assignments/:id", async (req, res) => {
  const aid = parse(id, req.params.id);
  const body = parse(
    z.object({ scheduled_hours: amount, actual_hours: amount.nullable() }).partial().strict(),
    req.body,
  );
  const keys = Object.keys(body) as (keyof typeof body)[];
  if (keys.length === 0) throw new HttpError(400, "Nothing to update.");
  await query(`update assignments set ${keys.map((k, i) => `${k} = $${i + 2}`).join(", ")} where id = $1`, [
    aid,
    ...keys.map((k) => body[k]),
  ]);
  res.json({ ok: true });
});

events.delete("/assignments/:id", async (req, res) => {
  await query("delete from assignments where id = $1", [parse(id, req.params.id)]);
  res.json({ ok: true });
});

const expenseBody = z.object({
  category: z.enum(EXPENSE_CATEGORIES),
  amount: amount,
  note: z.string().default(""),
});

events.post("/events/:id/expenses", async (req, res) => {
  const eid = parse(id, req.params.id);
  const body = parse(expenseBody, req.body);
  const row = await one<{ id: number }>(
    "insert into expenses (event_id, category, amount, note) values ($1, $2, $3, $4) returning id",
    [eid, body.category, body.amount, body.note],
  );
  res.status(201).json(row);
});

events.delete("/expenses/:id", async (req, res) => {
  await query("delete from expenses where id = $1", [parse(id, req.params.id)]);
  res.json({ ok: true });
});

const optionalCount = count.nullable();

const closeOut = z.object({
  // null hours means "worked as scheduled".
  actual_hours: z.array(z.object({ assignment_id: id, hours: amount.nullable() })).default([]),
  expenses: z.partialRecord(z.enum(EXPENSE_CATEGORIES), amount).default({}),
  quantity_left: z.array(z.object({ item_id: id, quantity: count })).default([]),
  results: z.object({
    interactions: optionalCount,
    samples: optionalCount,
    leads: optionalCount,
    sales: amount.nullable(),
  }),
  notes: z.string().optional(),
});

/**
 * Saves close-out values for one event and marks it complete. Expense categories are
 * submitted as totals: a changed total replaces that category's line items with one line.
 */
events.post("/events/:id/close-out", async (req, res) => {
  const eid = parse(id, req.params.id);
  const body = parse(closeOut, req.body);
  const e = await one<{ status: EventStatus; primary_goal: PrimaryGoal }>(
    "select e.status, c.primary_goal from events e join campaigns c on c.id = e.campaign_id where e.id = $1",
    [eid],
  );
  if (!e) throw notFound("Event");
  if (!RESULT_STATUSES.includes(e.status)) {
    throw new HttpError(400, "Results can be entered once the event has happened.");
  }
  if (body.results[e.primary_goal] == null) {
    throw new HttpError(400, `${GOAL_LABEL[e.primary_goal]} is required for this campaign.`);
  }
  await tx(async (db) => {
    for (const a of body.actual_hours) {
      await db.query("update assignments set actual_hours = $2 where id = $1 and event_id = $3", [a.assignment_id, a.hours, eid]);
    }
    for (const [category, total] of Object.entries(body.expenses)) {
      const current = await db.query<{ sum: number | null }>(
        "select sum(amount) as sum from expenses where event_id = $1 and category = $2",
        [eid, category],
      );
      if (Number(current.rows[0].sum ?? 0) === total) continue;
      await db.query("delete from expenses where event_id = $1 and category = $2", [eid, category]);
      if (total > 0) {
        await db.query("insert into expenses (event_id, category, amount, note) values ($1, $2, $3, 'Close-out total')", [
          eid,
          category,
          total,
        ]);
      }
    }
    for (const q of body.quantity_left) {
      const r = await db.query<{ quantity_sent: number }>(
        "select quantity_sent from inventory_records where event_id = $1 and item_id = $2",
        [eid, q.item_id],
      );
      const sent = r.rows[0]?.quantity_sent ?? 0;
      if (q.quantity > sent) throw new HttpError(400, `Quantity left (${q.quantity}) is more than was sent (${sent}).`);
      await db.query(
        `insert into inventory_records (event_id, item_id, quantity_sent, quantity_left) values ($1, $2, 0, $3)
         on conflict (event_id, item_id) do update set quantity_left = excluded.quantity_left`,
        [eid, q.item_id, q.quantity],
      );
    }
    const r = body.results;
    await db.query(
      `insert into results (event_id, interactions, samples, leads, sales) values ($1, $2, $3, $4, $5)
       on conflict (event_id) do update set interactions = excluded.interactions, samples = excluded.samples,
         leads = excluded.leads, sales = excluded.sales`,
      [eid, r.interactions, r.samples, r.leads, r.sales],
    );
    if (body.notes != null) await db.query("update events set notes = $2 where id = $1", [eid, body.notes]);
    await db.query("update events set status = 'complete', completed_at = coalesce(completed_at, now()) where id = $1", [eid]);
  });
  res.json({ ok: true });
});

/** Public endpoints used by location contacts from the booking email. */
export const respond = Router();

async function eventByToken(token: string) {
  return one<BookingResponse & { id: number }>(
    `select e.id, e.status, to_char(e.date, 'YYYY-MM-DD') as date, to_char(e.start_time, 'HH24:MI') as start_time,
       to_char(e.end_time, 'HH24:MI') as end_time, e.decline_reason,
       e.date < (now() at time zone a.timezone)::date as expired,
       l.name as location_name, l.address, l.city, cl.name as client_name, a.name as agency_name
     from events e join locations l on l.id = e.location_id join campaigns c on c.id = e.campaign_id
       join clients cl on cl.id = c.client_id cross join agency a
     where e.response_token = $1`,
    [token],
  );
}

respond.get("/respond/:token", async (req, res) => {
  const e = await eventByToken(req.params.token);
  if (!e) throw new HttpError(404, "This link is no longer valid.");
  res.json(e);
});

respond.post("/respond/:token", async (req, res) => {
  const body = parse(
    z.object({ answer: z.enum(["confirm", "decline"]), reason: z.string().trim().max(500).optional() }),
    req.body,
  );
  const e = await eventByToken(req.params.token);
  if (!e) throw new HttpError(404, "This link is no longer valid.");
  if (e.expired) throw new HttpError(410, "This event date has passed.");
  if (!BOOKED_STATUSES.includes(e.status)) throw new HttpError(409, "This booking can no longer be changed.");
  // The token and status guards make a stale link a no-op if the agency rebooked or cancelled meanwhile.
  const guard = "where response_token = $1 and status = any($2)";
  const changed =
    body.answer === "confirm"
      ? await execute(
          `update events set status = 'confirmed', confirmed_at = now(), responded_at = now(), decline_reason = null ${guard}`,
          [req.params.token, BOOKED_STATUSES],
        )
      : await execute(
          `update events set status = 'declined', confirmed_at = null, responded_at = now(), decline_reason = $3 ${guard}`,
          [req.params.token, BOOKED_STATUSES, body.reason || null],
        );
  if (changed === 0) throw new HttpError(409, "This booking can no longer be changed.");
  res.json(await eventByToken(req.params.token));
});
