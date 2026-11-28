import { Fragment, type ReactNode } from "react";
import { Link } from "react-router";
import type { CampaignSummary } from "../../shared/api.ts";
import { GOAL_LABEL } from "../../shared/domain.ts";
import { useApi } from "../api.ts";
import { money, num, pct, unitMoney } from "../format.ts";
import { ButtonLink } from "../ui/controls.tsx";
import { CampaignStatusBadge, Empty, LoadError, Loading, Meter } from "../ui/data.tsx";
import { AlertIcon } from "../ui/icons.tsx";
import { PageHeader } from "../ui/layout.tsx";
import { useLiveSearchParams } from "../ui/searchParams.ts";
import { ATTENTION_TONE } from "../ui/tones.ts";
import { dateSpan } from "./campaign/dates.ts";
import { ComparePicker } from "./compare/ComparePicker.tsx";
import { TwoCampaignView } from "./compare/TwoCampaignView.tsx";
import "./campaign/campaign.css";
import "./compare/compare.css";

type Row = { label: string; value: (c: CampaignSummary) => ReactNode };

/** Marks a number as a problem in words and tone. */
function Over({ when, children }: { when: boolean; children: string }) {
  if (!when) return children;
  return (
    <span className="camp-problem" data-tone={ATTENTION_TONE.campaign_overspend}>
      {children}
      <AlertIcon aria-hidden="true" />
      <span className="sr-only">over budget</span>
    </span>
  );
}

const GROUPS: { title: string; rows: Row[] }[] = [
  {
    title: "Campaign",
    rows: [
      { label: "Client", value: (c) => c.client_name },
      { label: "Status", value: (c) => <CampaignStatusBadge status={c.status} /> },
      { label: "Dates", value: (c) => dateSpan(c.start_date, c.end_date) },
      { label: "Primary goal", value: (c) => GOAL_LABEL[c.primary_goal] },
    ],
  },
  {
    title: "Progress",
    rows: [
      {
        label: "Events complete",
        value: (c) => (
          <div className="camp-cell-meter">
            <Meter value={c.metrics.completion} label={`${c.name} events complete`} />
            <span className="nowrap">
              {c.metrics.completeEvents} of {c.metrics.plannedEvents}
            </span>
          </div>
        ),
      },
      { label: "Stores confirmed", value: (c) => pct(c.metrics.confirmationRate) },
    ],
  },
  {
    title: "Money",
    rows: [
      { label: "Client pays", value: (c) => money(c.client_pays) },
      { label: "Cost budget", value: (c) => money(c.cost_budget) },
      { label: "Cost so far", value: (c) => money(c.metrics.cost) },
      { label: "Budget used", value: (c) => <Over when={c.cost_budget > 0 && c.metrics.cost > c.cost_budget}>{pct(c.metrics.budgetUtilization)}</Over> },
      { label: "Events over budget", value: (c) => <Over when={c.metrics.eventsOverBudget > 0}>{num(c.metrics.eventsOverBudget)}</Over> },
      { label: "Labour share of cost", value: (c) => pct(c.metrics.labourPct) },
      { label: "Margin to date", value: (c) => pct(c.metrics.profitMargin) },
    ],
  },
  {
    title: "Results",
    rows: [
      { label: "Interactions", value: (c) => num(c.metrics.results.interactions) },
      { label: "Samples", value: (c) => num(c.metrics.results.samples) },
      { label: "Leads", value: (c) => num(c.metrics.results.leads) },
    ],
  },
  {
    title: "Unit cost",
    rows: [
      { label: "Cost per interaction", value: (c) => unitMoney(c.metrics.costPerInteraction) },
      { label: "Cost per sample", value: (c) => unitMoney(c.metrics.costPerSample) },
      { label: "Cost per lead", value: (c) => unitMoney(c.metrics.costPerLead) },
    ],
  },
];

function MultiCampaignTable({ campaigns }: { campaigns: CampaignSummary[] }) {
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label="Campaign comparison">
      <table className="table table-sticky camp-compare camp-table">
        <thead>
          <tr>
            <td />
            {campaigns.map((c) => (
              <th key={c.id} scope="col">
                <Link to={`/campaigns/${c.id}`}>{c.name}</Link>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {GROUPS.map((g) => (
            <Fragment key={g.title}>
              <tr className="camp-compare-group">
                <th scope="colgroup" colSpan={campaigns.length + 1}>
                  {g.title}
                </th>
              </tr>
              {g.rows.map((r) => (
                <tr key={r.label}>
                  <th scope="row">{r.label}</th>
                  {campaigns.map((c) => (
                    <td key={c.id} className="tabular">
                      {r.value(c)}
                    </td>
                  ))}
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ComparePage() {
  const [params, updateParams] = useLiveSearchParams();
  const ids = params.get("ids") ?? "";
  const q = useApi<CampaignSummary[]>(`/compare?ids=${encodeURIComponent(ids)}`);
  const allCampaigns = useApi<CampaignSummary[]>("/campaigns");

  if (q.isPending || allCampaigns.isPending) return <Loading />;
  if (q.error) return <LoadError error={q.error} />;
  if (allCampaigns.error) return <LoadError error={allCampaigns.error} />;

  const selected = q.data;
  const catalog = allCampaigns.data;

  const setPair = (nextA: number | null, nextB: number | null) => {
    const nextIds = [nextA, nextB].filter((id): id is number => id != null);
    updateParams((p) => {
      if (nextIds.length > 0) p.set("ids", nextIds.join(","));
      else p.delete("ids");
    });
  };

  const handleSelect = (slot: "a" | "b", id: number) => {
    const curA = selected[0]?.id ?? null;
    const curB = selected[1]?.id ?? null;
    if (slot === "a") {
      if (id === curB) setPair(id, curA);
      else setPair(id, curB);
    } else {
      if (id === curA) setPair(curB, id);
      else setPair(curA, id);
    }
  };

  const handleSwap = () => {
    if (selected.length === 2) setPair(selected[1].id, selected[0].id);
  };

  return (
    <div className="cmp-page">
      <PageHeader back={{ to: "/campaigns", label: "Campaigns" }} title="Compare campaigns" />

      {selected.length === 2 ? (
        <>
          <ComparePicker campaigns={catalog} a={selected[0]} b={selected[1]} onSelect={handleSelect} onSwap={handleSwap} />
          <TwoCampaignView a={selected[0]} b={selected[1]} />
        </>
      ) : selected.length > 2 ? (
        <MultiCampaignTable campaigns={selected} />
      ) : (
        <>
          {catalog.length >= 2 && (
            <ComparePicker campaigns={catalog} a={selected[0] ?? null} b={null} onSelect={handleSelect} onSwap={handleSwap} />
          )}
          <Empty>
            <div className="camp-empty">
              <span>Select at least two campaigns to compare</span>
              <ButtonLink to="/campaigns">Choose campaigns</ButtonLink>
            </div>
          </Empty>
        </>
      )}
    </div>
  );
}
