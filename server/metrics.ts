import type {
  Assignment,
  AttentionEntry,
  Campaign,
  CampaignSummary,
  Client,
  EventRow,
  EventSummary,
  Expense,
  InventoryItem,
  InventoryRecord,
  InventoryUsage,
  Location,
  LocationPerformance,
  ResultRow,
  Staff,
} from "../shared/api.ts";
import {
  type AttentionKind,
  type CampaignMetrics,
  type CostBreakdown,
  type EventMetrics,
  type PrimaryGoal,
  emptyBreakdown,
  hasNoResponse,
  headlineFor,
  isLive,
  ratio,
} from "../shared/domain.ts";
import { day } from "../shared/format.ts";
import { one, query } from "./db.ts";

export async function agencyTimezone() {
  const row = await one<{ timezone: string }>("select timezone from agency where id = 1");
  return row?.timezone ?? "America/Edmonton";
}

/** Moves confirmed events whose end time has passed (in the agency's time zone) into needs results. */
export async function refreshStatuses() {
  const tz = await agencyTimezone();
  await query(
    `update events set status = 'needs_results'
     where status = 'confirmed' and (date + end_time) < (now() at time zone $1)`,
    [tz],
  );
}

export async function agencyToday() {
  const tz = await agencyTimezone();
  const row = await one<{ today: string }>("select to_char(now() at time zone $1, 'YYYY-MM-DD') as today", [tz]);
  return row!.today;
}

type Snapshot = Awaited<ReturnType<typeof loadSnapshot>>;

export async function loadSnapshot() {
  await refreshStatuses();
  const [today, clients, campaigns, locations, events, staff, assignments, items, records, expenses, results] =
    await Promise.all([
      agencyToday(),
      query<Client>("select * from clients order by name"),
      query<Campaign>(
        "select id, client_id, name, start_date, end_date, client_pays, cost_budget, primary_goal, planned_event_count, status from campaigns order by start_date desc, id desc",
      ),
      query<Location>("select * from locations order by name"),
      query<EventRow>(
        `select id, campaign_id, location_id, date, to_char(start_time, 'HH24:MI') as start_time,
           to_char(end_time, 'HH24:MI') as end_time, cost_budget, status, notes, requested_at, responded_at,
           confirmed_at, decline_reason, reminder_sent_at, completed_at
         from events order by date, start_time, id`,
      ),
      query<Staff>("select * from staff order by name"),
      query<Assignment>("select * from assignments order by id"),
      query<InventoryItem>("select * from inventory_items order by id"),
      query<InventoryRecord>("select * from inventory_records"),
      query<Expense>("select * from expenses order by id"),
      query<ResultRow>("select * from results"),
    ]);

  const by = <T, K>(rows: T[], key: (r: T) => K) => {
    const m = new Map<K, T[]>();
    for (const r of rows) {
      const k = key(r);
      const list = m.get(k);
      if (list) list.push(r);
      else m.set(k, [r]);
    }
    return m;
  };

  const staffById = new Map(staff.map((s) => [s.id, s]));
  const clientById = new Map(clients.map((c) => [c.id, c]));
  const campaignById = new Map(campaigns.map((c) => [c.id, c]));
  const locationById = new Map(locations.map((l) => [l.id, l]));
  const eventById = new Map(events.map((e) => [e.id, e]));
  const resultByEvent = new Map(results.map((r) => [r.event_id, r]));
  const assignmentsByEvent = by(assignments, (a) => a.event_id);
  const expensesByEvent = by(expenses, (e) => e.event_id);
  const recordsByEvent = by(records, (r) => r.event_id);
  const eventsByCampaign = by(events, (e) => e.campaign_id);
  const itemsByCampaign = by(items, (i) => i.campaign_id);

  const eventMetrics = new Map<number, EventMetrics>();
  for (const e of events) {
    const campaign = campaignById.get(e.campaign_id)!;
    const breakdown = emptyBreakdown();
    const eventAssignments = assignmentsByEvent.get(e.id) ?? [];
    for (const a of eventAssignments) {
      breakdown.labour += (a.actual_hours ?? a.scheduled_hours) * (staffById.get(a.staff_id)?.hourly_rate ?? 0);
    }
    for (const x of expensesByEvent.get(e.id) ?? []) breakdown[x.category] += x.amount;
    const expenseCost = breakdown.travel + breakdown.materials + breakdown.vendor + breakdown.other;
    const cost = breakdown.labour + expenseCost;
    const r = resultByEvent.get(e.id);
    const complete = e.status === "complete";
    const per = {
      costPerInteraction: complete ? ratio(cost, r?.interactions) : null,
      costPerSample: complete ? ratio(cost, r?.samples) : null,
      costPerLead: complete ? ratio(cost, r?.leads) : null,
    };
    eventMetrics.set(e.id, {
      labourCost: breakdown.labour,
      expenseCost,
      cost,
      breakdown,
      budgetUtilization: ratio(cost, e.cost_budget),
      overBudget: isLive(e.status) && e.cost_budget > 0 && cost > e.cost_budget,
      ...per,
      labourPct: ratio(breakdown.labour, cost),
      headline: headlineFor(campaign.primary_goal, per),
      staffCount: eventAssignments.length,
    });
  }

  const campaignMetrics = new Map<number, CampaignMetrics>();
  for (const c of campaigns) {
    const list = eventsByCampaign.get(c.id) ?? [];
    const live = list.filter((e) => isLive(e.status));
    const complete = live.filter((e) => e.status === "complete");
    const breakdown = emptyBreakdown();
    for (const e of live) addBreakdown(breakdown, eventMetrics.get(e.id)!.breakdown);
    const cost = sumBreakdown(breakdown);
    const resultsTotal = { interactions: 0, samples: 0, leads: 0, sales: 0 };
    let completeCost = 0;
    for (const e of complete) {
      completeCost += eventMetrics.get(e.id)!.cost;
      const r = resultByEvent.get(e.id);
      resultsTotal.interactions += r?.interactions ?? 0;
      resultsTotal.samples += r?.samples ?? 0;
      resultsTotal.leads += r?.leads ?? 0;
      resultsTotal.sales += r?.sales ?? 0;
    }
    const per = {
      costPerInteraction: ratio(completeCost, resultsTotal.interactions),
      costPerSample: ratio(completeCost, resultsTotal.samples),
      costPerLead: ratio(completeCost, resultsTotal.leads),
    };
    const planned = Math.max(c.planned_event_count, 0);
    campaignMetrics.set(c.id, {
      plannedEvents: planned,
      liveEvents: live.length,
      completeEvents: complete.length,
      requestedEver: live.filter((e) => e.requested_at != null).length,
      confirmedEver: live.filter((e) => e.confirmed_at != null).length,
      completion: ratio(complete.length, planned),
      confirmationRate: ratio(
        live.filter((e) => e.confirmed_at != null).length,
        live.filter((e) => e.requested_at != null).length,
      ),
      cost,
      breakdown,
      budgetUtilization: ratio(cost, c.cost_budget),
      profit: c.client_pays - cost,
      profitMargin: live.length === 0 ? null : ratio(c.client_pays - cost, c.client_pays),
      labourPct: ratio(breakdown.labour, cost),
      results: resultsTotal,
      completeCost,
      ...per,
      headline: headlineFor(c.primary_goal, per),
      eventsOverBudget: live.filter((e) => eventMetrics.get(e.id)!.overBudget).length,
    });
  }

  const summarizeEvent = (e: EventRow): EventSummary => {
    const campaign = campaignById.get(e.campaign_id)!;
    const location = locationById.get(e.location_id)!;
    return {
      ...e,
      location_name: location.name,
      location_city: location.city,
      campaign_name: campaign.name,
      client_id: campaign.client_id,
      client_name: clientById.get(campaign.client_id)?.name ?? "",
      primary_goal: campaign.primary_goal,
      metrics: eventMetrics.get(e.id)!,
      results: resultByEvent.get(e.id) ?? null,
    };
  };

  const summarizeCampaign = (c: Campaign): CampaignSummary => ({
    ...c,
    client_name: clientById.get(c.client_id)?.name ?? "",
    metrics: campaignMetrics.get(c.id)!,
  });

  return {
    today,
    clients,
    campaigns,
    locations,
    events,
    staff,
    assignments,
    items,
    records,
    expenses,
    results,
    staffById,
    clientById,
    campaignById,
    locationById,
    eventById,
    resultByEvent,
    assignmentsByEvent,
    expensesByEvent,
    recordsByEvent,
    eventsByCampaign,
    itemsByCampaign,
    eventMetrics,
    campaignMetrics,
    summarizeEvent,
    summarizeCampaign,
  };
}

export function addBreakdown(into: CostBreakdown, from: CostBreakdown) {
  for (const k of Object.keys(into) as (keyof CostBreakdown)[]) into[k] += from[k];
}

export const sumBreakdown = (b: CostBreakdown) => b.labour + b.travel + b.materials + b.vendor + b.other;

/** Assignments whose staff member is booked on another live event overlapping the same date and time. */
export function staffConflicts(snap: Snapshot, assignment: Assignment): string[] {
  const event = snap.eventById.get(assignment.event_id);
  if (!event || !isLive(event.status)) return [];
  const out: string[] = [];
  for (const other of snap.assignments) {
    if (other.staff_id !== assignment.staff_id || other.event_id === assignment.event_id) continue;
    const e = snap.eventById.get(other.event_id)!;
    if (!isLive(e.status) || e.date !== event.date) continue;
    if (e.start_time < event.end_time && event.start_time < e.end_time) {
      out.push(`${snap.locationById.get(e.location_id)!.name} ${e.start_time}–${e.end_time}`);
    }
  }
  return out;
}

export function inventoryUsage(snap: Snapshot, eventIds: number[], items: InventoryItem[]): InventoryUsage[] {
  const ids = new Set(eventIds);
  return items.map((item) => {
    let sent = 0;
    let left: number | null = null;
    let used: number | null = null;
    for (const r of snap.records) {
      if (r.item_id !== item.id || !ids.has(r.event_id)) continue;
      sent += r.quantity_sent;
      if (r.quantity_left != null) {
        left = (left ?? 0) + r.quantity_left;
        used = (used ?? 0) + r.quantity_sent - r.quantity_left;
      }
    }
    return { item_id: item.id, item_name: item.name, sent, left, used };
  });
}

export function locationPerformance(
  snap: Snapshot,
  events: EventRow[],
  goalFor: (e: EventRow) => PrimaryGoal,
  items: InventoryItem[],
): LocationPerformance[] {
  const groups = new Map<number, EventRow[]>();
  for (const e of events) {
    if (!isLive(e.status)) continue;
    const list = groups.get(e.location_id);
    if (list) list.push(e);
    else groups.set(e.location_id, [e]);
  }
  return [...groups.entries()].map(([locationId, list]) => {
    const loc = snap.locationById.get(locationId)!;
    const complete = list.filter((e) => e.status === "complete");
    const results = { interactions: 0, samples: 0, leads: 0, sales: 0 };
    let completeCost = 0;
    for (const e of complete) {
      completeCost += snap.eventMetrics.get(e.id)!.cost;
      const r = snap.resultByEvent.get(e.id);
      results.interactions += r?.interactions ?? 0;
      results.samples += r?.samples ?? 0;
      results.leads += r?.leads ?? 0;
      results.sales += r?.sales ?? 0;
    }
    const per = {
      costPerInteraction: ratio(completeCost, results.interactions),
      costPerSample: ratio(completeCost, results.samples),
      costPerLead: ratio(completeCost, results.leads),
    };
    return {
      location_id: locationId,
      location_name: loc.name,
      city: loc.city,
      events: list.length,
      complete: complete.length,
      cost: list.reduce((s, e) => s + snap.eventMetrics.get(e.id)!.cost, 0),
      results,
      ...per,
      headline: headlineFor(goalFor(list[0]), per),
      inventory: inventoryUsage(
        snap,
        list.map((e) => e.id),
        items,
      ),
    };
  });
}

/** Sorts best (lowest cost per result) to worst; locations without a result yet go last. */
export function sortByHeadline<T extends { headline: number | null }>(rows: T[]) {
  return rows.sort((a, b) => (a.headline ?? Infinity) - (b.headline ?? Infinity));
}

export function attentionItems(snap: Snapshot): AttentionEntry[] {
  const items: AttentionEntry[] = [];
  const now = Date.now();
  const label = (e: EventRow) => {
    const s = snap.summarizeEvent(e);
    return { title: `${s.location_name} · ${day(s.date)}`, campaign: `${s.client_name} — ${s.campaign_name}` };
  };
  const eventHref = (e: EventRow) => `/campaigns/${e.campaign_id}?event=${e.id}`;
  const eventItem = (kind: AttentionKind, e: EventRow, extra?: { detail: string; note: string }): AttentionEntry => {
    const { title, campaign } = label(e);
    return {
      kind,
      title,
      detail: extra ? `${campaign} · ${extra.detail}` : campaign,
      href: eventHref(e),
      subject: snap.locationById.get(e.location_id)!.name,
      context: snap.campaignById.get(e.campaign_id)!.name,
      note: extra?.note ?? null,
      date: e.date,
      event_id: e.id,
      count: 1,
    };
  };

  for (const e of snap.events) {
    if (hasNoResponse(e, now)) {
      items.push(eventItem("no_response", e));
    }
    if (e.status === "declined") {
      const reason = e.decline_reason;
      items.push(eventItem("declined", e, reason ? { detail: `“${reason}”`, note: `“${reason}”` } : undefined));
    }
    if (e.status === "confirmed" && (snap.assignmentsByEvent.get(e.id)?.length ?? 0) === 0) {
      items.push(eventItem("no_staff", e));
    }
    if (snap.eventMetrics.get(e.id)!.overBudget && e.status !== "complete" && snap.campaignById.get(e.campaign_id)!.status !== "completed") {
      const spend = `${money(snap.eventMetrics.get(e.id)!.cost)} of ${money(e.cost_budget)}`;
      items.push(eventItem("over_budget", e, { detail: spend, note: spend }));
    }
  }

  const needsResults = snap.events.filter((e) => e.status === "needs_results");
  if (needsResults.length > 0) {
    const title = `${needsResults.length} event${needsResults.length === 1 ? "" : "s"} waiting for results`;
    items.push({
      kind: "needs_results",
      title,
      detail: "Close out in the grid",
      href: "/close-out",
      subject: title,
      context: [...new Set(needsResults.map((e) => snap.campaignById.get(e.campaign_id)!.name))].join(", "),
      note: null,
      date: null,
      event_id: null,
      count: needsResults.length,
    });
  }

  for (const c of snap.campaigns) {
    const m = snap.campaignMetrics.get(c.id)!;
    if (c.status !== "completed" && c.cost_budget > 0 && m.cost > c.cost_budget) {
      items.push({
        kind: "campaign_overspend",
        title: c.name,
        detail: `${money(m.cost)} spent of ${money(c.cost_budget)} budget`,
        href: `/campaigns/${c.id}?tab=budget`,
        subject: c.name,
        context: snap.clientById.get(c.client_id)?.name ?? "",
        note: `${money(m.cost)} of ${money(c.cost_budget)}`,
        date: null,
        event_id: null,
        count: 1,
      });
    }
  }

  const seen = new Set<string>();
  for (const a of snap.assignments) {
    const e = snap.eventById.get(a.event_id)!;
    const conflicts = staffConflicts(snap, a);
    if (e.date < snap.today || conflicts.length === 0) continue;
    const key = `${a.staff_id}:${e.date}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const { title } = label(e);
    const name = snap.staffById.get(a.staff_id)!.name;
    items.push({
      kind: "double_booked",
      title: `${name} · ${day(e.date)}`,
      detail: `Overlapping shifts, including ${title}`,
      href: eventHref(e),
      subject: name,
      context: `${conflicts.length + 1} shifts overlap at ${e.start_time}`,
      note: null,
      date: e.date,
      event_id: e.id,
      count: 1,
    });
  }

  return items;
}

const moneyFmt = new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD", maximumFractionDigits: 0 });
export const money = (n: number) => moneyFmt.format(n);
