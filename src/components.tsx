import { useCallback } from "react";
import { Link, useSearchParams } from "react-router";
import type { CampaignSummary, EventSummary } from "../shared/api.ts";
import { HEADLINE_KPI_LABEL, type PrimaryGoal } from "../shared/domain.ts";
import { day, money, pct, timeRange, unitMoney } from "./format.ts";
import { CampaignStatusBadge, type Column, EventStatusBadge, Table } from "./ui/data.tsx";

/** Opens the event side panel over whatever page is showing. */
export function useOpenEvent() {
  const [params, setParams] = useSearchParams();
  return useCallback(
    (id: number) => {
      const next = new URLSearchParams(params);
      next.set("event", String(id));
      setParams(next);
    },
    [params, setParams],
  );
}

export function CampaignTable({
  campaigns,
  selectable,
  selected,
  onToggle,
}: {
  campaigns: CampaignSummary[];
  selectable?: boolean;
  selected?: Set<number>;
  onToggle?: (id: number) => void;
}) {
  const columns: Column<CampaignSummary>[] = [
    ...(selectable
      ? [
          {
            key: "select",
            header: <span className="sr-only">Compare</span>,
            cell: (c: CampaignSummary) => (
              <input
                type="checkbox"
                aria-label={`Compare ${c.name}`}
                checked={selected?.has(c.id) ?? false}
                onChange={() => onToggle?.(c.id)}
              />
            ),
          },
        ]
      : []),
    { key: "client", header: "Client", cell: (c) => c.client_name },
    {
      key: "campaign",
      header: "Campaign",
      cell: (c) => (
        <Link to={`/campaigns/${c.id}`} className="bold">
          {c.name}
        </Link>
      ),
    },
    { key: "status", header: "Status", cell: (c) => <CampaignStatusBadge status={c.status} /> },
    {
      key: "completion",
      header: "Completion",
      numeric: true,
      cell: (c) => `${c.metrics.completeEvents}/${c.metrics.plannedEvents} · ${pct(c.metrics.completion)}`,
    },
    { key: "budget", header: "Budget used", numeric: true, cell: (c) => pct(c.metrics.budgetUtilization) },
    { key: "margin", header: "Margin to date", numeric: true, cell: (c) => pct(c.metrics.profitMargin) },
    {
      key: "headline",
      header: "Headline KPI",
      numeric: true,
      cell: (c) => <HeadlineValue goal={c.primary_goal} value={c.metrics.headline} />,
    },
  ];
  return <Table columns={columns} rows={campaigns} rowKey={(c) => c.id} empty="No campaigns yet." caption="Campaigns" />;
}

export function HeadlineValue({ goal, value }: { goal: PrimaryGoal; value: number | null }) {
  return (
    <span title={HEADLINE_KPI_LABEL[goal]}>
      {unitMoney(value)} <span className="small muted">/{goal === "interactions" ? "interaction" : goal.slice(0, -1)}</span>
    </span>
  );
}

export function EventTable({
  events,
  showCampaign,
  selectable,
  selected,
  onToggle,
  empty = "No events match.",
}: {
  events: EventSummary[];
  showCampaign?: boolean;
  selectable?: boolean;
  selected?: Set<number>;
  onToggle?: (id: number) => void;
  empty?: string;
}) {
  const openEvent = useOpenEvent();
  const columns: Column<EventSummary>[] = [
    ...(selectable
      ? [
          {
            key: "select",
            header: <span className="sr-only">Select</span>,
            cell: (e: EventSummary) => (
              <input
                type="checkbox"
                aria-label={`Select ${e.location_name} on ${e.date}`}
                checked={selected?.has(e.id) ?? false}
                onChange={() => onToggle?.(e.id)}
              />
            ),
          },
        ]
      : []),
    {
      key: "location",
      header: "Location",
      cell: (e) => (
        <button type="button" className="link-button bold" onClick={() => openEvent(e.id)}>
          {e.location_name}
        </button>
      ),
    },
    { key: "city", header: "City", cell: (e) => e.location_city },
    ...(showCampaign
      ? [{ key: "campaign", header: "Campaign", cell: (e: EventSummary) => <Link to={`/campaigns/${e.campaign_id}`}>{e.campaign_name}</Link> }]
      : []),
    { key: "date", header: "Date", cell: (e) => <span className="nowrap">{day(e.date)}</span> },
    { key: "time", header: "Time", cell: (e) => <span className="nowrap">{timeRange(e.start_time, e.end_time)}</span> },
    { key: "status", header: "Status", cell: (e) => <EventStatusBadge status={e.status} /> },
    {
      key: "cost",
      header: "Cost / budget",
      numeric: true,
      cell: (e) => (
        <span className={e.metrics.overBudget ? "bold" : undefined}>
          {money(e.metrics.cost)} <span className="muted">/ {money(e.cost_budget)}</span>
          {e.metrics.overBudget && <span className="sr-only"> (over budget)</span>}
        </span>
      ),
    },
    { key: "headline", header: "Headline KPI", numeric: true, cell: (e) => <HeadlineValue goal={e.primary_goal} value={e.metrics.headline} /> },
  ];
  return <Table columns={columns} rows={events} rowKey={(e) => e.id} onRowClick={(e) => openEvent(e.id)} empty={empty} caption="Events" />;
}
