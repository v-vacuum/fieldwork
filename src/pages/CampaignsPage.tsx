import { useNavigate } from "react-router";
import type { CampaignSummary, Client } from "../../shared/api.ts";
import { CAMPAIGN_STATUSES, CAMPAIGN_STATUS_LABEL, GOAL_LABEL, PRIMARY_GOALS } from "../../shared/domain.ts";
import { useApi } from "../api.ts";
import { Tooltip, TooltipContent, TooltipTrigger } from "../components/ui/tooltip.tsx";
import { Button, ButtonLink } from "../ui/controls.tsx";
import { LoadError, Loading, useSelection } from "../ui/data.tsx";
import { FilterBar } from "../ui/FilterBar.tsx";
import { type FilterDef, useFilters } from "../ui/filters.ts";
import { CompareIcon, InfoIcon, PlusIcon } from "../ui/icons.tsx";
import { PageHeader, Section } from "../ui/layout.tsx";
import { numberBounds, PERCENT_UNIT } from "../ui/RangeSlider.tsx";
import { SelectionBar } from "../ui/SelectionBar.tsx";
import { CAMPAIGN_TONE } from "../ui/tones.ts";
import { CampaignTable } from "./campaign/CampaignTable.tsx";
import { byStatus } from "./campaign/order.ts";
import { plural } from "./campaign/work.ts";
import "./campaign/campaign.css";

const PERCENT_STEP = 0.05;

export function CampaignsPage() {
  const campaigns = useApi<CampaignSummary[]>("/campaigns");
  const clients = useApi<Client[]>("/clients");
  const selection = useSelection();
  const navigate = useNavigate();

  const all = campaigns.data ?? [];
  const defs: FilterDef<CampaignSummary>[] = [
    {
      kind: "multi",
      key: "status",
      label: "Status",
      options: CAMPAIGN_STATUSES.map((s) => ({ value: s, label: CAMPAIGN_STATUS_LABEL[s], tone: CAMPAIGN_TONE[s] })),
      get: (c) => c.status,
    },
    {
      kind: "multi",
      key: "client",
      label: "Client",
      options: (clients.data ?? []).map((c) => ({ value: c.id, label: c.name })),
      get: (c) => c.client_id,
    },
    { kind: "date", key: "dates", label: "Dates", get: (c) => ({ from: c.start_date, to: c.end_date }) },
    {
      kind: "multi",
      key: "goal",
      label: "Primary goal",
      options: PRIMARY_GOALS.map((g) => ({ value: g, label: GOAL_LABEL[g] })),
      get: (c) => c.primary_goal,
    },
    {
      kind: "number",
      key: "budget",
      label: "Budget used",
      ...numberBounds(
        all.map((c) => c.metrics.budgetUtilization),
        PERCENT_STEP,
      ),
      step: PERCENT_STEP,
      unit: PERCENT_UNIT,
      get: (c) => c.metrics.budgetUtilization,
    },
    {
      kind: "number",
      key: "margin",
      label: "Margin to date",
      ...numberBounds(
        all.map((c) => c.metrics.profitMargin),
        PERCENT_STEP,
      ),
      step: PERCENT_STEP,
      unit: PERCENT_UNIT,
      get: (c) => c.metrics.profitMargin,
    },
  ];
  const filters = useFilters(defs, (c) => `${c.name} ${c.client_name}`);

  if (campaigns.isPending) return <Loading />;
  if (campaigns.error) return <LoadError error={campaigns.error} />;
  const rows = filters.apply(campaigns.data).sort(byStatus);
  const count = selection.selected.size;

  return (
    <>
      <PageHeader
        title="Campaigns"
        actions={
          <ButtonLink to="/campaigns/new" variant="primary">
            <PlusIcon aria-hidden="true" />
            New campaign
          </ButtonLink>
        }
      />
      <Section title="All campaigns">
        <FilterBar
          filters={filters}
          searchLabel="Search campaigns"
          count={plural(rows.length, "campaign")}
          afterFilter={
            <Tooltip>
              <TooltipTrigger
                render={
                  <button type="button" className="filter-help" aria-label="How to compare campaigns">
                    <InfoIcon aria-hidden="true" />
                    <span>How to compare</span>
                  </button>
                }
              />
              <TooltipContent side="bottom" align="start">
                Check 2 or more campaigns in the table below, then click Compare in the bottom bar.
              </TooltipContent>
            </Tooltip>
          }
        />
        <CampaignTable campaigns={rows} selection={selection} empty={campaigns.data.length === 0 ? "No campaigns yet" : "No campaigns match"} />
      </Section>
      <SelectionBar count={count} noun="campaign" onClear={selection.clear}>
        <Button variant="primary" disabled={count < 2} onClick={() => navigate(`/compare?ids=${[...selection.selected].join(",")}`)}>
          <CompareIcon aria-hidden="true" />
          {count < 2 ? "Select another to compare" : `Compare ${count}`}
        </Button>
      </SelectionBar>
    </>
  );
}
