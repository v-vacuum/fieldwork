import type { ReactNode } from "react";
import { Link } from "react-router";
import type { CampaignDetail } from "../../../shared/api.ts";
import { HEADLINE_KPI_LABEL, ratio } from "../../../shared/domain.ts";
import { money, pct, unitMoney } from "../../format.ts";
import { Meter } from "../../ui/data.tsx";
import { AlertIcon } from "../../ui/icons.tsx";
import { ATTENTION_TONE } from "../../ui/tones.ts";
import { plural } from "./work.ts";

export type Figure = {
  label: string;
  value: ReactNode;
  /** The target the value counts toward, like "of 30". */
  of?: string;
  /** Progress to that target, 0–1. */
  meter?: number | null;
  /** What's wrong, in words. */
  problem?: ReactNode;
};

/** Numbers to look at, never to act on: no boxes, no fills, no buttons. */
export function Figures({ label, figures, layout = "row" }: { label: string; figures: Figure[]; layout?: "row" | "rail" }) {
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
          {f.problem && (
            <dd className="camp-problem" data-tone={PROBLEM_TONE}>
              <AlertIcon aria-hidden="true" />
              {f.problem}
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}

const PROBLEM_TONE = ATTENTION_TONE.campaign_overspend;

export function budgetFigure(c: CampaignDetail): Figure {
  const over = c.metrics.cost - c.cost_budget;
  return {
    label: "Budget used",
    value: money(c.metrics.cost),
    of: `of ${money(c.cost_budget)}`,
    meter: c.metrics.budgetUtilization,
    problem: c.cost_budget > 0 && over > 0 ? `${money(over)} over budget` : undefined,
  };
}

export const plannedMargin = (c: { client_pays: number; cost_budget: number }) => ratio(c.client_pays - c.cost_budget, c.client_pays);

export function marginFigure(c: CampaignDetail): Figure {
  return {
    label: "Margin to date",
    value: pct(c.metrics.profitMargin),
    of: `vs ${pct(plannedMargin(c))} planned`,
    problem: c.metrics.profit < 0 ? `${money(-c.metrics.profit)} loss` : undefined,
  };
}

/** The campaign's headline numbers. Ones with nothing to show yet are left out. */
export function CampaignNumbers({ campaign: c }: { campaign: CampaignDetail }) {
  const m = c.metrics;
  const figures: (Figure | null)[] = [
    {
      label: "Events complete",
      value: m.completeEvents,
      of: `of ${m.plannedEvents}`,
      meter: m.completion,
    },
    budgetFigure(c),
    m.confirmationRate == null ? null : { label: "Stores confirmed", value: pct(m.confirmationRate), of: `of ${m.requestedEver} asked` },
    m.headline == null ? null : { label: HEADLINE_KPI_LABEL[c.primary_goal], value: unitMoney(m.headline) },
    m.cost > 0 ? marginFigure(c) : null,
  ];
  return (
    <section className="camp-numbers no-print" aria-label="Numbers">
      <Figures label="Numbers" layout="rail" figures={figures.filter((f) => f != null)} />
      {m.eventsOverBudget > 0 && (
        <Link to="?tab=budget" className="camp-problem" data-tone={ATTENTION_TONE.over_budget}>
          <AlertIcon aria-hidden="true" />
          {plural(m.eventsOverBudget, "event")} over budget
        </Link>
      )}
    </section>
  );
}
