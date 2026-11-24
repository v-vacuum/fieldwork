import type { ReactNode } from "react";
import { Link } from "react-router";
import type { CampaignSummary, EventSummary, Overview } from "../../../shared/api.ts";
import { EVENT_STATUS_LABEL, ratio } from "../../../shared/domain.ts";
import { DASH, day, money, pct } from "../../format.ts";
import { addDays } from "./dates.ts";
import { AlertIcon } from "./icons.tsx";

const WEEK_DAYS = 7;

/** A headline number with a small bar. The breakdown replaces the bar once the tile is tall enough to hold it. */
function Figure({
  value,
  problem,
  sub,
  mark,
  children,
}: {
  value: ReactNode;
  problem?: string;
  sub: ReactNode;
  mark: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <div className="figure">
        <span className="figure-value" data-problem={problem != null}>
          {value}
        </span>
        {problem ? <Problem>{problem}</Problem> : <span className="figure-sub">{sub}</span>}
      </div>
      <div className="figure-mark">{mark}</div>
      <div className="figure-more">{children}</div>
    </>
  );
}

/** Marks a number as wrong with an icon and words, so the colour isn't the only cue. */
export function Problem({ children }: { children: ReactNode }) {
  return (
    <span className="problem">
      <AlertIcon />
      {children}
    </span>
  );
}

/** A share of a whole as a thin bar. Shares above the whole fill it and change tone. */
export function ShareBar({ value, label, warn }: { value: number | null; label: string; warn?: boolean }) {
  const share = Math.max(0, Math.min(1, value ?? 0));
  return (
    <span className="share" role="img" aria-label={`${label}: ${pct(value)}`} data-problem={warn && value != null && value > 1}>
      <span style={{ inlineSize: `${share * 100}%` }} />
    </span>
  );
}

export function ActiveFigure({ value, campaigns }: { value: number; campaigns: CampaignSummary[] }) {
  const active = campaigns.filter((c) => c.status === "active");
  const done = active.reduce((sum, c) => sum + c.metrics.completeEvents, 0);
  const planned = active.reduce((sum, c) => sum + c.metrics.plannedEvents, 0);
  return (
    <Figure
      value={value}
      sub={`${done} of ${planned} events done`}
      mark={<ShareBar value={ratio(done, planned)} label="Events done" />}
    >
      <ul className="figure-rows">
        {active.map((c) => (
          <li key={c.id}>
            <Link to={`/campaigns/${c.id}`} className="figure-row">
              <span className="row-title">{c.name}</span>
              <span className="tabular">
                {c.metrics.completeEvents}/{c.metrics.plannedEvents}
              </span>
              <ShareBar value={c.metrics.completion} label={`${c.name} events complete`} />
            </Link>
          </li>
        ))}
      </ul>
    </Figure>
  );
}

export function WeekFigure({ events, today }: { events: EventSummary[]; today: string }) {
  const confirmed = events.filter((e) => e.status === "confirmed").length;
  const days = Array.from({ length: WEEK_DAYS }, (_, i) => {
    const date = addDays(today, i);
    return { date, count: events.filter((e) => e.date === date).length };
  });
  const most = Math.max(1, ...days.map((d) => d.count));
  const bars = (
    <ul className="week-bars">
      {days.map((d) => (
        <li key={d.date}>
          <span className="sr-only">
            {day(d.date)}: {d.count}
          </span>
          <span className="week-count" aria-hidden="true">
            {d.count || ""}
          </span>
          <span className="week-bar" data-empty={d.count === 0} style={{ blockSize: `${(d.count / most) * 100}%` }} />
          <span className="week-day" aria-hidden="true">
            {day(d.date).slice(0, 2)}
          </span>
        </li>
      ))}
    </ul>
  );
  return (
    <Figure
      value={events.length}
      sub={confirmed === events.length && confirmed > 0 ? "All confirmed" : `${confirmed} ${EVENT_STATUS_LABEL.confirmed.toLowerCase()}`}
      mark={bars}
    >
      {bars}
    </Figure>
  );
}

export function BudgetFigure({ kpis, campaigns }: { kpis: Overview["kpis"]; campaigns: CampaignSummary[] }) {
  const over = kpis.cost - kpis.costBudget;
  const spending = [...campaigns]
    .filter((c) => c.metrics.cost > 0)
    .sort((a, b) => (b.metrics.budgetUtilization ?? 0) - (a.metrics.budgetUtilization ?? 0));
  return (
    <Figure
      value={pct(kpis.budgetUtilization)}
      problem={kpis.budgetUtilization != null && over > 0 ? `${money(over)} over budget` : undefined}
      sub={`${money(kpis.cost)} of ${money(kpis.costBudget)}`}
      mark={<ShareBar value={kpis.budgetUtilization} label="Budget used" warn />}
    >
      <ul className="figure-rows">
        {spending.map((c) => (
          <li key={c.id}>
            <Link to={`/campaigns/${c.id}?tab=budget`} className="figure-row">
              <span className="row-title">{c.name}</span>
              <BudgetUsed value={c.metrics.budgetUtilization} />
              <ShareBar value={c.metrics.budgetUtilization} label={`${c.name} budget used`} warn />
            </Link>
          </li>
        ))}
      </ul>
    </Figure>
  );
}

export function MarginFigure({ kpis }: { kpis: Overview["kpis"] }) {
  const profit = kpis.clientPays - kpis.cost;
  return (
    <Figure
      value={pct(kpis.profitMargin)}
      problem={kpis.profitMargin != null && profit < 0 ? `${money(-profit)} loss` : undefined}
      sub={`${money(profit)} of ${money(kpis.clientPays)}`}
      mark={<ShareBar value={kpis.profitMargin} label="Margin" />}
    >
      <dl className="figure-pairs">
        <dt>Client pays</dt>
        <dd>{money(kpis.clientPays)}</dd>
        <dt>Cost</dt>
        <dd>{money(kpis.cost)}</dd>
        <dt>Profit</dt>
        <dd>{money(profit)}</dd>
      </dl>
    </Figure>
  );
}

export function BudgetUsed({ value }: { value: number | null }) {
  if (value == null || value <= 1) return <span className="tabular">{pct(value)}</span>;
  return (
    <Problem>
      <span className="tabular">{pct(value)}</span>
      <span className="sr-only">, over budget</span>
    </Problem>
  );
}

export function Margin({ value }: { value: number | null }) {
  if (value == null) return <span className="muted">{DASH}</span>;
  if (value >= 0) return <span className="tabular">{pct(value)}</span>;
  return (
    <Problem>
      <span className="tabular">{pct(value)}</span>
      <span className="sr-only">, losing money</span>
    </Problem>
  );
}
