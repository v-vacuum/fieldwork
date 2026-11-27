import type { ReactNode } from "react";
import { Link } from "react-router";
import type { CampaignDetail } from "../../../shared/api.ts";
import { HEADLINE_KPI_LABEL, ratio } from "../../../shared/domain.ts";
import { DASH, money, pct, unitMoney } from "../../format.ts";
import { Meter } from "../../ui/data.tsx";
import { AlertIcon } from "../../ui/icons.tsx";
import { ATTENTION_TONE } from "../../ui/tones.ts";
import { plural } from "./work.ts";

export type Figure = {
  label: string;
  value: ReactNode;
  /** The target the value counts toward, like "of 30". */
  of?: string;
  /** Short muted helper caption explaining empty or contextual values. */
  hint?: ReactNode;
  /** Progress to that target, 0–1. */
  meter?: number | null;
  /** What's wrong, in words. */
  problem?: ReactNode;
};

/** Numbers to look at, never to act on. Supports row, rail, and persistent KPI strip layouts. */
export function Figures({ label, figures, layout = "row" }: { label: string; figures: Figure[]; layout?: "row" | "rail" | "strip" }) {
  return (
    <dl className="camp-figures" data-layout={layout} aria-label={label}>
      {figures.map((f) => (
        <div key={f.label} className="camp-figure">
          <dt className="camp-figure-label">{f.label}</dt>
          <dd className="camp-figure-value">
            {f.value} {f.of && <span className="camp-figure-of">{f.of}</span>}
          </dd>
          {f.meter !== undefined && (
            <dd className="camp-figure-meter">
              <Meter value={f.meter} label={f.label} tone={f.problem ? PROBLEM_TONE : undefined} />
            </dd>
          )}
          {f.problem ? (
            <dd className="camp-problem" data-tone={PROBLEM_TONE}>
              <AlertIcon aria-hidden="true" />
              {f.problem}
            </dd>
          ) : (
            f.hint && <dd className="camp-figure-hint small muted">{f.hint}</dd>
          )}
        </div>
      ))}
    </dl>
  );
}

const PROBLEM_TONE = ATTENTION_TONE.campaign_overspend;

export function budgetFigure(c: CampaignDetail): Figure {
  const over = c.metrics.cost - c.cost_budget;
  const campaignOver = c.cost_budget > 0 && over > 0;
  return {
    label: "Budget used",
    value: money(c.metrics.cost),
    of: `of ${money(c.cost_budget)}`,
    meter: c.metrics.budgetUtilization,
    problem: campaignOver
      ? `${money(over)} over budget`
      : c.metrics.eventsOverBudget > 0
        ? (
            <Link to="?tab=budget" className="camp-problem-link">
              {plural(c.metrics.eventsOverBudget, "event")} over budget
            </Link>
          )
        : undefined,
    hint: !campaignOver && c.metrics.eventsOverBudget === 0 && c.cost_budget > 0 ? `${pct(c.metrics.budgetUtilization)} spent` : undefined,
  };
}

export const plannedMargin = (c: { client_pays: number; cost_budget: number }) => ratio(c.client_pays - c.cost_budget, c.client_pays);

export function marginFigure(c: CampaignDetail): Figure {
  const hasCost = c.metrics.cost > 0;
  return {
    label: "Margin to date",
    value: hasCost ? pct(c.metrics.profitMargin) : DASH,
    of: hasCost ? `vs ${pct(plannedMargin(c))} planned` : undefined,
    hint: !hasCost ? `Planned ${pct(plannedMargin(c))}` : undefined,
    problem: c.metrics.profit < 0 ? `${money(-c.metrics.profit)} loss` : undefined,
  };
}

/** Persistent 5-KPI strip above campaign tabs. Always renders all 5 PRD metrics with "—" when empty. */
export function CampaignNumbers({ campaign: c }: { campaign: CampaignDetail }) {
  const m = c.metrics;
  const figures: Figure[] = [
    {
      label: "Events complete",
      value: m.completeEvents,
      of: `of ${m.plannedEvents}`,
      meter: m.completion,
      hint: m.liveEvents === 0 ? "Add events to start" : `${pct(m.completion)} complete`,
    },
    {
      label: "Stores confirmed",
      value: pct(m.confirmationRate),
      of: m.requestedEver > 0 ? `of ${m.requestedEver} asked` : undefined,
      hint: m.requestedEver === 0 ? "After first request" : undefined,
    },
    budgetFigure(c),
    {
      label: HEADLINE_KPI_LABEL[c.primary_goal],
      value: unitMoney(m.headline),
      hint: m.headline == null ? "After first result" : `${plural(m.completeEvents, "completed event")}`,
    },
    marginFigure(c),
  ];
  return (
    <section className="camp-kpi-strip no-print" aria-label="Campaign KPIs">
      <Figures label="Campaign KPIs" layout="strip" figures={figures} />
    </section>
  );
}
