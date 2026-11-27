import { Link, type To } from "react-router";
import type { EventSummary } from "../shared/api.ts";
import { HEADLINE_KPI_LABEL, type PrimaryGoal } from "../shared/domain.ts";
import { DASH, day, money, timeRange, unitMoney } from "./format.ts";
import { Badge, type Column, EventStatusBadge, type Selection, Table } from "./ui/data.tsx";
import { ChevronRightIcon } from "./ui/icons.tsx";
import { useLiveSearchParams } from "./ui/searchParams.ts";
import { ATTENTION_TONE, WARNING_TONE } from "./ui/tones.ts";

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
  goal,
  selection,
  empty = "No events match.",
}: {
  events: EventSummary[];
  showCampaign?: boolean;
  /** For a store's own page, where every row would repeat it. The date names the row instead. */
  hideStore?: boolean;
  /** When all events belong to one campaign, labels the KPI column with that campaign's goal. */
  goal?: PrimaryGoal;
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
      key: "staff",
      header: "Staff",
      cell: (e) =>
        e.status === "confirmed" && e.metrics.staffCount === 0 ? (
          <Badge tone={WARNING_TONE}>No staff</Badge>
        ) : e.metrics.staffCount > 0 ? (
          <span className="tabular nowrap">{e.metrics.staffCount} staff</span>
        ) : (
          <span className="muted">{DASH}</span>
        ),
    },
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
    {
      key: "headline",
      header: goal ? HEADLINE_KPI_LABEL[goal] : "Unit cost",
      numeric: true,
      cell: (e) => <HeadlineValue goal={e.primary_goal} value={e.metrics.headline} />,
    },
    {
      key: "open",
      header: <span className="sr-only">Open event</span>,
      cell: () => <ChevronRightIcon className="camp-open" aria-hidden="true" />,
    },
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
