import { Router } from "express";
import { z } from "zod";
import type { Agency, EmailRecord, LocationSummary, StaffSummary } from "../../shared/api.ts";
import { isLive } from "../../shared/domain.ts";
import { one, query } from "../db.ts";
import { HttpError, id, money, notFound, parse } from "../http.ts";
import { loadSnapshot, locationPerformance, staffConflicts } from "../metrics.ts";

export const directory = Router();

directory.get("/clients", async (_req, res) => {
  res.json(await query("select * from clients order by name"));
});

const locationFields = z.object({
  name: z.string().trim().min(1, "Name is required"),
  address: z.string().trim().default(""),
  city: z.string().trim().default(""),
  contact_name: z.string().trim().default(""),
  contact_email: z.string().trim().default(""),
  contact_phone: z.string().trim().default(""),
});

directory.get("/locations", async (_req, res) => {
  const snap = await loadSnapshot();
  res.json(
    snap.locations.map((l) => {
      const list = snap.events.filter((e) => e.location_id === l.id && isLive(e.status));
      return {
        ...l,
        event_count: list.length,
        upcoming_count: list.filter((e) => e.date >= snap.today).length,
        next_date: list.find((e) => e.date >= snap.today)?.date ?? null,
      };
    }),
  );
});

directory.get("/locations/:id", async (req, res) => {
  const lid = parse(id, req.params.id);
  const snap = await loadSnapshot();
  const loc = snap.locationById.get(lid);
  if (!loc) throw notFound("Location");
  const list = snap.events.filter((e) => e.location_id === lid);
  const campaignIds = new Set(list.map((e) => e.campaign_id));
  const items = snap.items.filter((i) => campaignIds.has(i.campaign_id));
  const [totals] = locationPerformance(snap, list, () => "interactions", items);
  const summary: LocationSummary = {
    ...loc,
    today: snap.today,
    events: list.map(snap.summarizeEvent),
    totals: totals ?? {
      location_id: lid,
      location_name: loc.name,
      city: loc.city,
      events: 0,
      complete: 0,
      cost: 0,
      results: { interactions: 0, samples: 0, leads: 0, sales: 0 },
      costPerInteraction: null,
      costPerSample: null,
      costPerLead: null,
      headline: null,
      inventory: [],
    },
  };
  res.json(summary);
});

directory.post("/locations", async (req, res) => {
  const b = parse(locationFields, req.body);
  const row = await one(
    `insert into locations (name, address, city, contact_name, contact_email, contact_phone)
     values ($1, $2, $3, $4, $5, $6) returning *`,
    [b.name, b.address, b.city, b.contact_name, b.contact_email, b.contact_phone],
  );
  res.status(201).json(row);
});

directory.patch("/locations/:id", async (req, res) => {
  const lid = parse(id, req.params.id);
  const b = parse(locationFields, req.body);
  const row = await one(
    `update locations set name = $2, address = $3, city = $4, contact_name = $5, contact_email = $6, contact_phone = $7
     where id = $1 returning *`,
    [lid, b.name, b.address, b.city, b.contact_name, b.contact_email, b.contact_phone],
  );
  if (!row) throw notFound("Location");
  res.json(row);
});

const staffFields = z.object({
  name: z.string().trim().min(1, "Name is required"),
  email: z.string().trim().default(""),
  hourly_rate: money,
});

directory.get("/staff", async (_req, res) => {
  const snap = await loadSnapshot();
  const out: StaffSummary[] = snap.staff.map((s) => ({
    ...s,
    upcoming: snap.assignments
      .filter((a) => a.staff_id === s.id)
      .map((a) => ({ a, e: snap.eventById.get(a.event_id)! }))
      .filter(({ e }) => isLive(e.status) && e.date >= snap.today)
      .sort((x, y) => (x.e.date + x.e.start_time).localeCompare(y.e.date + y.e.start_time))
      .map(({ a, e }) => ({
        ...a,
        date: e.date,
        start_time: e.start_time,
        end_time: e.end_time,
        location_name: snap.locationById.get(e.location_id)!.name,
        campaign_name: snap.campaignById.get(e.campaign_id)!.name,
        campaign_id: e.campaign_id,
        conflicts: staffConflicts(snap, a),
      })),
  }));
  res.json(out);
});

directory.post("/staff", async (req, res) => {
  const b = parse(staffFields, req.body);
  res.status(201).json(
    await one("insert into staff (name, email, hourly_rate) values ($1, $2, $3) returning *", [b.name, b.email, b.hourly_rate]),
  );
});

directory.patch("/staff/:id", async (req, res) => {
  const sid = parse(id, req.params.id);
  const b = parse(staffFields, req.body);
  const row = await one("update staff set name = $2, email = $3, hourly_rate = $4 where id = $1 returning *", [
    sid,
    b.name,
    b.email,
    b.hourly_rate,
  ]);
  if (!row) throw notFound("Staff member");
  res.json(row);
});

directory.get("/settings", async (_req, res) => {
  res.json(await one<Agency>("select name, timezone, reply_email, logo_data_url from agency where id = 1"));
});

const MAX_LOGO_BYTES = 300_000;

directory.patch("/settings", async (req, res) => {
  const b = parse(
    z.object({
      name: z.string().trim().min(1, "Agency name is required"),
      timezone: z.string().refine((tz) => Intl.supportedValuesOf("timeZone").includes(tz), "Unknown time zone"),
      reply_email: z.string().trim(),
      logo_data_url: z.string().startsWith("data:image/").max(MAX_LOGO_BYTES, "Logo must be under 200 KB").nullable(),
    }),
    req.body,
  );
  await query("update agency set name = $1, timezone = $2, reply_email = $3, logo_data_url = $4 where id = 1", [
    b.name,
    b.timezone,
    b.reply_email,
    b.logo_data_url,
  ]);
  res.json({ ok: true });
});

directory.get("/emails", async (req, res) => {
  const limit = Math.min(Number(req.query.limit ?? 100), 500);
  if (!Number.isFinite(limit)) throw new HttpError(400, "Bad limit.");
  res.json(
    await query<EmailRecord>(
      "select id, event_id, kind, to_address, subject, html, delivered_via, sent_at from emails order by sent_at desc, id desc limit $1",
      [limit],
    ),
  );
});
