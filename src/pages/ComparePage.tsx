import { Link, useSearchParams } from "react-router";
import type { CampaignSummary } from "../../shared/api.ts";
import { GOAL_LABEL, HEADLINE_KPI_LABEL } from "../../shared/domain.ts";
import { useApi } from "../api.ts";
import { money, num, pct, range, unitMoney } from "../format.ts";
import { Empty, LoadError, Loading } from "../ui/data.tsx";
import { PageHeader } from "../ui/layout.tsx";

const ROWS: { label: string; value: (c: CampaignSummary) => string }[] = [
  { label: "Client", value: (c) => c.client_name },
  { label: "Dates", value: (c) => range(c.start_date, c.end_date) },
  { label: "Primary goal", value: (c) => GOAL_LABEL[c.primary_goal] },
  { label: "Completion", value: (c) => `${pct(c.metrics.completion)} (${c.metrics.completeEvents}/${c.metrics.plannedEvents})` },
  { label: "Confirmation rate", value: (c) => pct(c.metrics.confirmationRate) },
  { label: "Client pays", value: (c) => money(c.client_pays) },
  { label: "Cost budget", value: (c) => money(c.cost_budget) },
  { label: "Actual cost", value: (c) => money(c.metrics.cost) },
  { label: "Budget used", value: (c) => pct(c.metrics.budgetUtilization) },
  { label: "Profit margin", value: (c) => pct(c.metrics.profitMargin) },
  { label: "Labour cost %", value: (c) => pct(c.metrics.labourPct) },
  { label: "Events over budget", value: (c) => num(c.metrics.eventsOverBudget) },
  { label: "Interactions", value: (c) => num(c.metrics.results.interactions) },
  { label: "Samples", value: (c) => num(c.metrics.results.samples) },
  { label: "Leads", value: (c) => num(c.metrics.results.leads) },
  { label: "Cost per interaction", value: (c) => unitMoney(c.metrics.costPerInteraction) },
  { label: "Cost per sample", value: (c) => unitMoney(c.metrics.costPerSample) },
  { label: "Cost per lead", value: (c) => unitMoney(c.metrics.costPerLead) },
  { label: "Headline KPI", value: (c) => `${HEADLINE_KPI_LABEL[c.primary_goal]}: ${unitMoney(c.metrics.headline)}` },
];

export function ComparePage() {
  const [params] = useSearchParams();
  const ids = params.get("ids") ?? "";
  const q = useApi<CampaignSummary[]>(`/compare?ids=${ids}`);
  if (q.isPending) return <Loading />;
  if (q.error) return <LoadError error={q.error} />;
  return (
    <>
      <PageHeader eyebrow={<Link to="/campaigns">Campaigns</Link>} title="Compare campaigns" />
      {q.data.length < 2 ? (
        <Empty>Pick two or more campaigns on the campaigns page to compare.</Empty>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr-only">Metric</span>
                </th>
                {q.data.map((c) => (
                  <th key={c.id} scope="col">
                    <Link to={`/campaigns/${c.id}`}>{c.name}</Link>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.label}>
                  <th scope="row">{r.label}</th>
                  {q.data.map((c) => (
                    <td key={c.id} className="tabular">
                      {r.value(c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
