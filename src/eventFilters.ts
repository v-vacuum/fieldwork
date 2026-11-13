import type { EventSummary } from "../shared/api.ts";
import { EVENT_DISPLAY_STATUSES, EVENT_DISPLAY_STATUS_LABEL, eventDisplayStatus } from "../shared/domain.ts";
import { num } from "./format.ts";
import type { FilterDef } from "./ui/filters.ts";
import { MONEY_UNIT, numberBounds, PERCENT_UNIT } from "./ui/RangeSlider.tsx";
import type { Option } from "./ui/Select.tsx";
import { EVENT_TONE } from "./ui/tones.ts";

export const EVENT_FILTER_KEYS = ["status", "date", "campaign", "client", "location", "cost", "budget"] as const;
export type EventFilterKey = (typeof EVENT_FILTER_KEYS)[number];

const COST_STEP = 50;
const PERCENT_STEP = 0.05;

/** Distinct options in the events, by name, with how many events each has. */
function optionsFrom<T>(events: readonly T[], value: (e: T) => number, label: (e: T) => string): Option<number>[] {
  const byValue = new Map<number, { label: string; count: number }>();
  for (const e of events) {
    const entry = byValue.get(value(e));
    if (entry) entry.count += 1;
    else byValue.set(value(e), { label: label(e), count: 1 });
  }
  return [...byValue].map(([v, o]) => ({ value: v, label: o.label, detail: num(o.count) })).sort((a, b) => a.label.localeCompare(b.label));
}

/** Filters for any list of events. Campaigns, clients and stores are the ones the events use. */
export function eventFilterDefs<T extends EventSummary>(events: readonly T[], keys: readonly EventFilterKey[] = EVENT_FILTER_KEYS): FilterDef<T>[] {
  const statusCounts = new Map(EVENT_DISPLAY_STATUSES.map((s) => [s, 0]));
  for (const e of events) {
    const s = eventDisplayStatus(e);
    statusCounts.set(s, (statusCounts.get(s) ?? 0) + 1);
  }
  const defs: Record<EventFilterKey, FilterDef<T>> = {
    status: {
      kind: "multi",
      key: "status",
      label: "Status",
      options: EVENT_DISPLAY_STATUSES.map((s) => ({ value: s, label: EVENT_DISPLAY_STATUS_LABEL[s], tone: EVENT_TONE[s], detail: num(statusCounts.get(s)) })),
      get: (e) => eventDisplayStatus(e),
    },
    date: { kind: "date", key: "date", label: "Date", params: ["from", "to"], get: (e) => e.date },
    campaign: {
      kind: "multi",
      key: "campaign",
      label: "Campaign",
      options: optionsFrom(
        events,
        (e) => e.campaign_id,
        (e) => e.campaign_name,
      ),
      get: (e) => e.campaign_id,
    },
    client: {
      kind: "multi",
      key: "client",
      label: "Client",
      options: optionsFrom(
        events,
        (e) => e.client_id,
        (e) => e.client_name,
      ),
      get: (e) => e.client_id,
    },
    location: {
      kind: "multi",
      key: "location",
      label: "Store",
      options: optionsFrom(
        events,
        (e) => e.location_id,
        (e) => e.location_name,
      ),
      get: (e) => e.location_id,
    },
    cost: {
      kind: "number",
      key: "cost",
      label: "Cost",
      ...numberBounds(
        events.map((e) => e.metrics.cost),
        COST_STEP,
      ),
      step: COST_STEP,
      unit: MONEY_UNIT,
      get: (e) => e.metrics.cost,
    },
    budget: {
      kind: "number",
      key: "budget",
      label: "Budget used",
      ...numberBounds(
        events.map((e) => e.metrics.budgetUtilization),
        PERCENT_STEP,
      ),
      step: PERCENT_STEP,
      unit: PERCENT_UNIT,
      get: (e) => e.metrics.budgetUtilization,
    },
  };
  return keys.map((k) => defs[k]);
}

export const eventSearchText = (e: EventSummary) => `${e.location_name} ${e.location_city} ${e.campaign_name} ${e.client_name}`;
