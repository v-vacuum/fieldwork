import { Router } from "express";
import { z } from "zod";
import type { CampaignDetail, CampaignSummary, Overview } from "../../shared/api.ts";
import { BOOKABLE_STATUSES, CAMPAIGN_STATUSES, PRIMARY_GOALS, emptyBreakdown, isLive, ratio } from "../../shared/domain.ts";
import { one, query, tx } from "../db.ts";
import { sendBookingRequest } from "../email.ts";
import { HttpError, clockTime, count, id, isoDate, amount, notFound, parse } from "../http.ts";
import {
  addBreakdown,
  agencyToday,
  attentionItems,
  inventoryUsage,
  loadSnapshot,
  locationPerformance,
  sortByHeadline,
} from "../metrics.ts";

export const campaigns = Router();

const campaignFields = z.object({
  name: z.string().trim().min(1, "Name is required"),
  start_date: isoDate,
  end_date: isoDate,
  client_pays: amount,
  cost_budget: amount,
  primary_goal: z.enum(PRIMARY_GOALS),
  planned_event_count: count,
  status: z.enum(CAMPAIGN_STATUSES),
});

const newClient = z.object({
  name: z.string().trim().min(1, "Client name is required"),
  contact_name: z.string().trim().default(""),
  contact_email: z.string().trim().default(""),
});

const createCampaign = campaignFields
  .extend({ client_id: id.optional(), new_client: newClient.optional() })
  .refine((v) => v.client_id != null || v.new_client != null, { message: "Pick or create a client" })
  .refine((v) => v.end_date >= v.start_date, { message: "End date must be on or after the start date" });

campaigns.get("/overview", async (_req, res) => {
  const snap = await loadSnapshot();
  const weekEnd = addDays(snap.today, 7);
  const upcoming = snap.events.filter((e) => isLive(e.status) && e.date >= snap.today && e.date < weekEnd);
  const counted = snap.campaigns.filter((c) => c.status !== "draft" && snap.campaignMetrics.get(c.id)!.liveEvents > 0);
  let pays = 0;
  let cost = 0;
  let budget = 0;
  for (const c of counted) {
    pays += c.client_pays;
    budget += c.cost_budget;
    cost += snap.campaignMetrics.get(c.id)!.cost;
  }
  const byClient = new Map<number, { pays: number; cost: number }>();
  for (const c of counted) {
    const entry = byClient.get(c.client_id) ?? { pays: 0, cost: 0 };
    entry.pays += c.client_pays;
    entry.cost += snap.campaignMetrics.get(c.id)!.cost;
    byClient.set(c.client_id, entry);
  }
  const overview: Overview = {
    today: snap.today,
    kpis: {
      activeCampaigns: snap.campaigns.filter((c) => c.status === "active").length,
      eventsThisWeek: upcoming.length,
      budgetUtilization: ratio(cost, budget),
      profitMargin: ratio(pays - cost, pays),
      clientPays: pays,
      costBudget: budget,
      cost,
    },
    attention: attentionItems(snap),
    upcoming: upcoming.map(snap.summarizeEvent),
    campaigns: snap.campaigns
      .map(snap.summarizeCampaign)
      .sort((a, b) => (a.metrics.profitMargin ?? Infinity) - (b.metrics.profitMargin ?? Infinity)),
    clientMargins: [...byClient.entries()]
      .map(([clientId, v]) => ({
        client_id: clientId,
        client_name: snap.clientById.get(clientId)!.name,
        client_pays: v.pays,
        cost: v.cost,
        margin: ratio(v.pays - v.cost, v.pays),
      }))
      .sort((a, b) => (a.margin ?? 0) - (b.margin ?? 0)),
  };
  res.json(overview);
});

campaigns.get("/campaigns", async (_req, res) => {
  const snap = await loadSnapshot();
  res.json(snap.campaigns.map(snap.summarizeCampaign) satisfies CampaignSummary[]);
});

campaigns.get("/compare", async (req, res) => {
  const ids = String(req.query.ids ?? "")
    .split(",")
    .map(Number)
    .filter(Number.isInteger);
  const snap = await loadSnapshot();
  res.json(
    ids.flatMap((cid) => {
      const c = snap.campaignById.get(cid);
      return c ? [snap.summarizeCampaign(c)] : [];
    }),
  );
});

campaigns.post("/campaigns", async (req, res) => {
  const body = parse(createCampaign, req.body);
  const created = await tx(async (db) => {
    let clientId = body.client_id;
    if (body.new_client) {
      const c = await db.query<{ id: number }>(
        "insert into clients (name, contact_name, contact_email) values ($1, $2, $3) returning id",
        [body.new_client.name, body.new_client.contact_name, body.new_client.contact_email],
      );
      clientId = c.rows[0].id;
    }
    const r = await db.query<{ id: number }>(
      `insert into campaigns (client_id, name, start_date, end_date, client_pays, cost_budget, primary_goal, planned_event_count, status)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning id`,
      [
        clientId,
        body.name,
        body.start_date,
        body.end_date,
        body.client_pays,
        body.cost_budget,
        body.primary_goal,
        body.planned_event_count,
        body.status,
      ],
    );
    return r.rows[0];
  });
  res.status(201).json(created);
});

campaigns.get("/campaigns/:id", async (req, res) => {
  const cid = parse(id, req.params.id);
  const snap = await loadSnapshot();
  const c = snap.campaignById.get(cid);
  if (!c) throw notFound("Campaign");
  const events = snap.eventsByCampaign.get(cid) ?? [];
  const items = snap.itemsByCampaign.get(cid) ?? [];
  const live = events.filter((e) => isLive(e.status));
  const budgetByCategory = emptyBreakdown();
  for (const e of live) addBreakdown(budgetByCategory, snap.eventMetrics.get(e.id)!.breakdown);
  const detail: CampaignDetail = {
    ...snap.summarizeCampaign(c),
    client: snap.clientById.get(c.client_id)!,
    events: events.map(snap.summarizeEvent),
    items,
    records: snap.records.filter((r) => events.some((e) => e.id === r.event_id)),
    inventory: inventoryUsage(
      snap,
      live.map((e) => e.id),
      items,
    ),
    performance: sortByHeadline(locationPerformance(snap, events, () => c.primary_goal, items)),
    budgetByCategory,
  };
  res.json(detail);
});

campaigns.patch("/campaigns/:id", async (req, res) => {
  const cid = parse(id, req.params.id);
  const body = parse(
    campaignFields.partial().extend({ client_id: id.optional() }).strict(),
    req.body,
  );
  const keys = Object.keys(body) as (keyof typeof body)[];
  if (keys.length === 0) throw new HttpError(400, "Nothing to update.");
  const current = await one<{ start_date: string; end_date: string }>("select start_date, end_date from campaigns where id = $1", [cid]);
  if (!current) throw notFound("Campaign");
  if ((body.end_date ?? current.end_date) < (body.start_date ?? current.start_date)) {
    throw new HttpError(400, "End date must be on or after the start date.");
  }
  const sets = keys.map((k, i) => `${k} = $${i + 2}`).join(", ");
  await query(`update campaigns set ${sets} where id = $1`, [cid, ...keys.map((k) => body[k])]);
  res.json({ ok: true });
});

campaigns.post("/campaigns/:id/duplicate", async (req, res) => {
  const cid = parse(id, req.params.id);
  const body = parse(z.object({ start_date: isoDate.optional() }), req.body ?? {});
  const created = await tx(async (db) => {
    // Days to move the copy by: zero keeps the original dates.
    const r = await db.query<{ id: number; shift: number }>(
      `insert into campaigns (client_id, name, start_date, end_date, client_pays, cost_budget, primary_goal, planned_event_count, status)
       select client_id, name || ' (copy)', coalesce($2::date, start_date),
         end_date + (coalesce($2::date, start_date) - start_date), client_pays, cost_budget, primary_goal, planned_event_count, 'draft'
       from campaigns where id = $1
       returning id, start_date - (select start_date from campaigns where id = $1) as shift`,
      [cid, body.start_date ?? null],
    );
    if (r.rows.length === 0) throw notFound("Campaign");
    const { id: newId, shift } = r.rows[0];
    await db.query(
      `insert into events (campaign_id, location_id, date, start_time, end_time, cost_budget, notes)
       select $2, location_id, date + $3::int, start_time, end_time, cost_budget, '' from events
       where campaign_id = $1 and status <> 'cancelled'`,
      [cid, newId, shift],
    );
    await db.query("insert into inventory_items (campaign_id, name) select $2, name from inventory_items where campaign_id = $1", [
      cid,
      newId,
    ]);
    return { id: newId };
  });
  res.status(201).json(created);
});

campaigns.post("/campaigns/:id/split-budget", async (req, res) => {
  const cid = parse(id, req.params.id);
  await splitBudget(cid);
  res.json({ ok: true });
});

async function splitBudget(cid: number) {
  await query(
    `update events e set cost_budget = round(c.cost_budget / nullif(n.count, 0), 2)
     from campaigns c, (select count(*) from events where campaign_id = $1 and status <> 'cancelled') n
     where e.campaign_id = $1 and c.id = $1 and e.status <> 'cancelled'`,
    [cid],
  );
}

const eventFields = z.object({
  location_id: id,
  date: isoDate,
  start_time: clockTime,
  end_time: clockTime,
  cost_budget: amount,
  notes: z.string().default(""),
});

campaigns.post("/campaigns/:id/events", async (req, res) => {
  const cid = parse(id, req.params.id);
  const body = parse(
    eventFields.refine((v) => v.end_time > v.start_time, { message: "End time must be after start time" }),
    req.body,
  );
  const row = await one<{ id: number }>(
    `insert into events (campaign_id, location_id, date, start_time, end_time, cost_budget, notes)
     values ($1, $2, $3, $4, $5, $6, $7) returning id`,
    [cid, body.location_id, body.date, body.start_time, body.end_time, body.cost_budget, body.notes],
  );
  res.status(201).json(row);
});

const csvRow = z
  .object({
    date: isoDate,
    start_time: clockTime,
    end_time: clockTime,
    location_name: z.string().trim().min(1, "Location name is required"),
    address: z.string().trim().default(""),
    city: z.string().trim().default(""),
    contact_name: z.string().trim().default(""),
    contact_email: z.string().trim().default(""),
    cost_budget: amount.default(0),
  })
  .refine((v) => v.end_time > v.start_time, { message: "End time must be after start time" });

campaigns.post("/campaigns/:id/import", async (req, res) => {
  const cid = parse(id, req.params.id);
  const body = req.body as { rows?: unknown[]; split_budget?: boolean };
  if (!Array.isArray(body.rows) || body.rows.length === 0) throw new HttpError(400, "The file has no rows.");
  const rows = body.rows.map((r, i) => {
    try {
      return parse(csvRow, r);
    } catch (err) {
      throw new HttpError(400, `Row ${i + 2}: ${(err as Error).message}`);
    }
  });
  const matched = new Set<number>();
  const created = new Set<number>();
  let updatedContacts = 0;
  await tx(async (db) => {
    for (const r of rows) {
      const existing = await db.query<{ id: number; contact_name: string; contact_email: string }>(
        "select id, contact_name, contact_email from locations where lower(name) = lower($1) and lower(address) = lower($2) and lower(city) = lower($3)",
        [r.location_name, r.address, r.city],
      );
      const found = existing.rows[0];
      let locationId = found?.id;
      if (found) {
        if (!created.has(found.id)) matched.add(found.id);
        const name = r.contact_name || found.contact_name;
        const email = r.contact_email || found.contact_email;
        if (name !== found.contact_name || email !== found.contact_email) {
          await db.query("update locations set contact_name = $2, contact_email = $3 where id = $1", [found.id, name, email]);
          updatedContacts++;
        }
      } else {
        const inserted = await db.query<{ id: number }>(
          "insert into locations (name, address, city, contact_name, contact_email) values ($1, $2, $3, $4, $5) returning id",
          [r.location_name, r.address, r.city, r.contact_name, r.contact_email],
        );
        locationId = inserted.rows[0].id;
        created.add(locationId);
      }
      await db.query(
        "insert into events (campaign_id, location_id, date, start_time, end_time, cost_budget) values ($1, $2, $3, $4, $5, $6)",
        [cid, locationId, r.date, r.start_time, r.end_time, r.cost_budget],
      );
    }
  });
  if (body.split_budget) await splitBudget(cid);
  res.status(201).json({ imported: rows.length, existingLocations: matched.size, newLocations: created.size, updatedContacts });
});

campaigns.post("/campaigns/:id/booking-requests", async (req, res) => {
  const cid = parse(id, req.params.id);
  const body = parse(z.object({ event_ids: z.array(id).optional() }), req.body ?? {});
  const today = await agencyToday();
  const targets = body.event_ids?.length
    ? await query<{ id: number }>(
        "select id from events where campaign_id = $1 and id = any($2) and status = any($3) and date >= $4",
        [cid, body.event_ids, BOOKABLE_STATUSES, today],
      )
    : await query<{ id: number }>("select id from events where campaign_id = $1 and status = 'unscheduled' and date >= $2", [cid, today]);
  for (const e of targets) await sendBookingRequest(e.id);
  if (targets.length > 0) await query("update campaigns set status = 'active' where id = $1 and status = 'draft'", [cid]);
  res.json({ sent: targets.length });
});

campaigns.post("/campaigns/:id/items", async (req, res) => {
  const cid = parse(id, req.params.id);
  const body = parse(z.object({ name: z.string().trim().min(1, "Item name is required") }), req.body);
  const row = await one<{ id: number }>("insert into inventory_items (campaign_id, name) values ($1, $2) returning id", [
    cid,
    body.name,
  ]);
  res.status(201).json(row);
});

campaigns.delete("/items/:id", async (req, res) => {
  await query("delete from inventory_items where id = $1", [parse(id, req.params.id)]);
  res.json({ ok: true });
});

campaigns.put("/inventory", async (req, res) => {
  const body = parse(
    z.object({
      records: z.array(
        // Omitting quantity_left keeps the stored value; null clears it.
        z.object({ event_id: id, item_id: id, quantity_sent: count, quantity_left: count.nullable().optional() }),
      ),
    }),
    req.body,
  );
  await tx(async (db) => {
    for (const r of body.records) {
      const existing = await db.query<{ quantity_left: number | null }>(
        "select quantity_left from inventory_records where event_id = $1 and item_id = $2",
        [r.event_id, r.item_id],
      );
      const left = r.quantity_left === undefined ? (existing.rows[0]?.quantity_left ?? null) : r.quantity_left;
      if (left != null && left > r.quantity_sent) {
        throw new HttpError(400, `Quantity left (${left}) can't be more than quantity sent (${r.quantity_sent}).`);
      }
      await db.query(
        `insert into inventory_records (event_id, item_id, quantity_sent, quantity_left) values ($1, $2, $3, $4)
         on conflict (event_id, item_id) do update set quantity_sent = excluded.quantity_sent, quantity_left = excluded.quantity_left`,
        [r.event_id, r.item_id, r.quantity_sent, left],
      );
    }
  });
  res.json({ ok: true });
});

const CSV_COLUMNS = [
  "date",
  "start_time",
  "end_time",
  "location",
  "city",
  "status",
  "cost_budget",
  "labour_cost",
  "expense_cost",
  "total_cost",
  "interactions",
  "samples",
  "leads",
  "sales",
  "notes",
] as const;

const FORMULA_START = /^[=+\-@\t\r]/;

const csvCell = (v: unknown) => {
  const raw = v == null ? "" : String(v);
  // A leading quote stops spreadsheets from evaluating text such as "=HYPERLINK(...)" as a formula.
  const s = typeof v === "string" && FORMULA_START.test(raw) ? `'${raw}` : raw;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

campaigns.get("/campaigns/:id/export.csv", async (req, res) => {
  const cid = parse(id, req.params.id);
  const snap = await loadSnapshot();
  const c = snap.campaignById.get(cid);
  if (!c) throw notFound("Campaign");
  const lines = [CSV_COLUMNS.join(",")];
  for (const e of (snap.eventsByCampaign.get(cid) ?? []).map(snap.summarizeEvent)) {
    lines.push(
      [
        e.date,
        e.start_time,
        e.end_time,
        e.location_name,
        e.location_city,
        e.status,
        e.cost_budget,
        e.metrics.labourCost.toFixed(2),
        e.metrics.expenseCost.toFixed(2),
        e.metrics.cost.toFixed(2),
        e.results?.interactions,
        e.results?.samples,
        e.results?.leads,
        e.results?.sales,
        e.notes,
      ]
        .map(csvCell)
        .join(","),
    );
  }
  const filename = `${c.name.replace(/[^\w-]+/g, "-").toLowerCase()}-events.csv`;
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.send(lines.join("\n"));
});

function addDays(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
