import type { ReactNode } from "react";
import type { CampaignSummary } from "../../../shared/api.ts";
import { HeadlineValue } from "../../components.tsx";
import { pct } from "../../format.ts";
import { CampaignStatusBadge, type Column, Meter, type Selection, Table } from "../../ui/data.tsx";
import { AlertIcon, ChevronRightIcon } from "../../ui/icons.tsx";
import { ATTENTION_TONE } from "../../ui/tones.ts";
import { dateSpan } from "./dates.ts";

const isOverBudget = (c: CampaignSummary) => c.cost_budget > 0 && c.metrics.cost > c.cost_budget;

const columns: Column<CampaignSummary>[] = [
  { key: "campaign", header: "Campaign", primary: true, cell: (c) => c.name, secondary: (c) => c.client_name },
  { key: "status", header: "Status", cell: (c) => <CampaignStatusBadge status={c.status} /> },
  { key: "dates", header: <span className="camp-wide">Dates</span>, cell: (c) => <span className="camp-wide nowrap">{dateSpan(c.start_date, c.end_date)}</span> },
  {
    key: "progress",
    header: "Complete",
    cell: (c) => (
      <div className="camp-cell-meter">
        <Meter value={c.metrics.completion} label={`${c.name} events complete`} />
        <span className="tabular nowrap">
          {c.metrics.completeEvents} of {c.metrics.plannedEvents}
        </span>
      </div>
    ),
  },
  {
    key: "budget",
    header: "Budget used",
    cell: (c) => {
      const over = isOverBudget(c);
      return (
        <div className="camp-cell-meter" data-tone={over ? ATTENTION_TONE.campaign_overspend : undefined}>
          <Meter value={c.metrics.budgetUtilization} label={`${c.name} budget used`} tone={over ? ATTENTION_TONE.campaign_overspend : undefined} />
          <span className={over ? "camp-problem" : "tabular nowrap"}>
            {pct(c.metrics.budgetUtilization)}
            {over && (
              <>
                <AlertIcon aria-hidden="true" />
                <span className="sr-only">over budget</span>
              </>
            )}
          </span>
        </div>
      );
    },
  },
  {
    key: "margin",
    header: <span className="camp-wide">Margin to date</span>,
    numeric: true,
    cell: (c) => <span className="camp-wide">{pct(c.metrics.profitMargin)}</span>,
  },
  {
    key: "headline",
    header: <span className="camp-wide">Unit cost</span>,
    numeric: true,
    cell: (c) => (
      <span className="camp-wide">
        <HeadlineValue goal={c.primary_goal} value={c.metrics.headline} />
      </span>
    ),
  },
  {
    key: "open",
    header: (
      <span className="camp-wide">
        <span className="sr-only">Open</span>
      </span>
    ),
    cell: () => (
      <span className="camp-wide">
        <ChevronRightIcon className="camp-open" aria-hidden="true" />
      </span>
    ),
  },
];

/** Every row opens its campaign. */
export function CampaignTable({ campaigns, selection, empty }: { campaigns: CampaignSummary[]; selection: Selection; empty: ReactNode }) {
  return (
    <div className="camp-table">
      <Table
        columns={columns}
        rows={campaigns}
        rowKey={(c) => c.id}
        rowHref={(c) => `/campaigns/${c.id}`}
        empty={empty}
        caption="Campaigns"
        selection={selection}
        rowLabel={(c) => c.name}
      />
    </div>
  );
}
