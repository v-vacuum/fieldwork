import { Link, type To } from "react-router";
import type { CampaignSummary, EventSummary } from "../shared/api.ts";
import { HEADLINE_KPI_LABEL, type PrimaryGoal } from "../shared/domain.ts";
import { day, money, pct, timeRange, unitMoney } from "./format.ts";
import { CampaignStatusBadge, type Column, EventStatusBadge, type Selection, Table } from "./ui/data.tsx";
import { useLiveSearchParams } from "./ui/searchParams.ts";
import { ATTENTION_TONE } from "./ui/tones.ts";

/** Address that opens the event side panel over whatever page is showing. */
export function useEventHref(): (id: number) => To {
  const [params] = useLiveSearchParams();
  return (id) => {
    const next = new URLSearchParams(params);
    next.set("event", String(id));
    return { search: next.toString() };
  };
}

/** Opens the event side panel over whatever page is showing. */
export function useOpenEvent() {
  const [, updateParams] = useLiveSearchParams();
  return (id: number) => updateParams((next) => next.set("event", String(id)));
}

const campaignColumns: Column<CampaignSummary>[] = [
  { key: "campaign", header: "Campaign", primary: true, cell: (c) => c.name, secondary: (c) => c.client_name },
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

export function CampaignTable({
  campaigns,
  selection,
  empty = "No campaigns yet.",
}: {
  campaigns: CampaignSummary[];
  selection?: Selection;
  empty?: string;
}) {
  return (
    <Table
      columns={campaignColumns}
      rows={campaigns}
      rowKey={(c) => c.id}
      rowHref={(c) => `/campaigns/${c.id}`}
      empty={empty}
      caption="Campaigns"
      selection={selection}
      rowLabel={(c) => c.name}
    />
  );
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
  hideStore,
  selection,
  empty = "No events match.",
}: {
  events: EventSummary[];
  showCampaign?: boolean;
  /** For a store's own page, where every row would repeat it. The date names the row instead. */
  hideStore?: boolean;
  selection?: Selection;
  empty?: string;
}) {
  const eventHref = useEventHref();
  const columns: Column<EventSummary>[] = [
    {
      key: "date",
      header: "Date",
      primary: hideStore,
      cell: (e) => <span className="nowrap">{day(e.date)}</span>,
      secondary: (e) => <span className="nowrap tabular">{timeRange(e.start_time, e.end_time)}</span>,
    },
    ...(hideStore
      ? []
      : [{ key: "location", header: "Store", primary: true, cell: (e: EventSummary) => e.location_name, secondary: (e: EventSummary) => e.location_city }]),
    ...(showCampaign
      ? [
          {
            key: "campaign",
            header: "Campaign",
            cell: (e: EventSummary) => <Link to={`/campaigns/${e.campaign_id}`}>{e.campaign_name}</Link>,
            secondary: (e: EventSummary) => e.client_name,
          },
        ]
      : []),
    { key: "status", header: "Status", cell: (e) => <EventStatusBadge event={e} /> },
    {
      key: "cost",
      header: "Cost / budget",
      numeric: true,
      cell: (e) => (
        <span>
          <span className={e.metrics.overBudget ? "bold tone-text" : undefined} data-tone={ATTENTION_TONE.over_budget}>
            {money(e.metrics.cost)}
          </span>{" "}
          <span className="muted">/ {money(e.cost_budget)}</span>
          {e.metrics.overBudget && <span className="sr-only"> (over budget)</span>}
        </span>
      ),
    },
    { key: "headline", header: "Headline KPI", numeric: true, cell: (e) => <HeadlineValue goal={e.primary_goal} value={e.metrics.headline} /> },
  ];
  return (
    <Table
      columns={columns}
      rows={events}
      rowKey={(e) => e.id}
      rowHref={(e) => eventHref(e.id)}
      empty={empty}
      caption="Events"
      selection={selection}
      rowLabel={(e) => `${e.location_name} on ${e.date}`}
    />
  );
}
