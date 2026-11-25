import { Link } from "react-router";
import type { CampaignSummary } from "../../../shared/api.ts";
import type { CampaignStatus } from "../../../shared/domain.ts";
import { CampaignStatusBadge } from "../../ui/data.tsx";
import { BudgetUsed, Margin, ShareBar } from "./Figures.tsx";

const STATUS_RANK: Record<CampaignStatus, number> = { active: 0, draft: 1, completed: 2 };

export function CampaignList({ campaigns }: { campaigns: CampaignSummary[] }) {
  const rows = [...campaigns].sort(
    (a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || a.start_date.localeCompare(b.start_date),
  );
  return (
    <div className="campaign-list">
      <div className="campaign-row campaign-head" aria-hidden="true">
        <span>Campaign</span>
        <span data-col="status">Status</span>
        <span>Events done</span>
        <span data-col="budget">Budget used</span>
        <span data-col="margin">Margin</span>
      </div>
      <ul className="rows">
        {rows.map((c) => (
          <li key={c.id}>
            <Link to={`/campaigns/${c.id}`} className="tile-link campaign-row">
              <span className="row-main">
                <span className="row-title">{c.name}</span>
                <span className="row-sub">{c.client_name}</span>
              </span>
              <span data-col="status">
                <CampaignStatusBadge status={c.status} />
              </span>
              <span className="campaign-progress">
                <span className="sr-only">
                  {c.metrics.completeEvents} of {c.metrics.plannedEvents} events done
                </span>
                <span className="campaign-bar" aria-hidden="true">
                  <ShareBar value={c.metrics.completion} label="" />
                </span>
                <span className="tabular" aria-hidden="true">
                  {c.metrics.completeEvents}/{c.metrics.plannedEvents}
                </span>
              </span>
              <span data-col="budget">
                <span className="sr-only">Budget used </span>
                <BudgetUsed value={c.metrics.budgetUtilization} />
              </span>
              <span data-col="margin">
                <span className="sr-only">Margin </span>
                <Margin value={c.metrics.profitMargin} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
