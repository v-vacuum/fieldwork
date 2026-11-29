import { Fragment, type ReactNode, useState } from "react";
import { Link } from "react-router";
import type { CampaignSummary } from "../../../shared/api.ts";
import { GOAL_LABEL, HEADLINE_KPI_LABEL } from "../../../shared/domain.ts";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/tooltip.tsx";
import { DASH, money, num, pct, unitMoney } from "../../format.ts";
import { Checkbox } from "../../ui/controls.tsx";
import { Badge, CampaignStatusBadge } from "../../ui/data.tsx";
import { AlertIcon, InfoIcon } from "../../ui/icons.tsx";
import { ATTENTION_TONE } from "../../ui/tones.ts";
import { dateSpan } from "../campaign/dates.ts";
import { plannedMargin } from "../campaign/Figures.tsx";
import { clamp, EPS, formatPts, slotBg, slotColor } from "./palette.ts";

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

function overCountCell(c: CampaignSummary) {
  return (
    <>
      <Over when={c.metrics.eventsOverBudget > 0}>{num(c.metrics.eventsOverBudget)}</Over>
      {c.metrics.liveEvents > 0 && <span className="small muted"> of {num(c.metrics.liveEvents)}</span>}
    </>
  );
}

/* ---------- 2-Campaign Summary (Hero + Butterfly Table) ---------- */

function WinnerPill({
  aVal,
  bVal,
  higherBetter,
  describe,
}: {
  aVal: number | null;
  bVal: number | null;
  higherBetter: boolean;
  describe: (absDiff: number) => string;
}) {
  if (aVal == null || bVal == null) {
    return <span className="small muted">Not enough data yet</span>;
  }
  const diff = aVal - bVal;
  if (Math.abs(diff) < EPS) {
    return <span className="small muted">Tied</span>;
  }
  const aWins = higherBetter ? diff > 0 : diff < 0;
  return (
    <span className="cmp-pill">
      <span className="cmp-swatch" data-shape="dot" style={{ background: slotColor(aWins ? 0 : 1) }} aria-hidden="true" />
      <span>
        {aWins ? "A" : "B"} {describe(Math.abs(diff))}
      </span>
    </span>
  );
}

function PairHeroStrip({ a, b }: { a: CampaignSummary; b: CampaignSummary }) {
  const sameGoal = a.primary_goal === b.primary_goal;
  const headlineLabel = sameGoal ? HEADLINE_KPI_LABEL[a.primary_goal] : "Cost per interaction";
  const headA = sameGoal ? a.metrics.headline : a.metrics.costPerInteraction;
  const headB = sameGoal ? b.metrics.headline : b.metrics.costPerInteraction;
  const maxHead = Math.max(headA ?? 0, headB ?? 0);

  const overA = a.cost_budget > 0 && a.metrics.cost > a.cost_budget;
  const overB = b.cost_budget > 0 && b.metrics.cost > b.cost_budget;

  const cards = [
    {
      title: "Events complete",
      valA: `${a.metrics.completeEvents}/${a.metrics.plannedEvents}`,
      subA: pct(a.metrics.completion),
      pctA: clamp((a.metrics.completion ?? 0) * 100, 0, 100),
      warnA: false,
      valB: `${b.metrics.completeEvents}/${b.metrics.plannedEvents}`,
      subB: pct(b.metrics.completion),
      pctB: clamp((b.metrics.completion ?? 0) * 100, 0, 100),
      warnB: false,
      foot: <WinnerPill aVal={a.metrics.completion} bVal={b.metrics.completion} higherBetter describe={(d) => `+${formatPts(d)} ahead`} />,
    },
    {
      title: "Budget used",
      valA: pct(a.metrics.budgetUtilization),
      subA: `${money(a.metrics.cost)} of ${money(a.cost_budget)}`,
      pctA: clamp((a.metrics.budgetUtilization ?? 0) * 100, 0, 100),
      warnA: overA,
      valB: pct(b.metrics.budgetUtilization),
      subB: `${money(b.metrics.cost)} of ${money(b.cost_budget)}`,
      pctB: clamp((b.metrics.budgetUtilization ?? 0) * 100, 0, 100),
      warnB: overB,
      foot: <WinnerPill aVal={a.metrics.budgetUtilization} bVal={b.metrics.budgetUtilization} higherBetter={false} describe={(d) => `${formatPts(d)} leaner`} />,
    },
    {
      title: headlineLabel,
      valA: unitMoney(headA),
      subA: a.metrics.completeEvents > 0 ? `${a.metrics.completeEvents} closed` : "No results yet",
      pctA: headA != null && maxHead > 0 ? (headA / maxHead) * 100 : 0,
      warnA: false,
      valB: unitMoney(headB),
      subB: b.metrics.completeEvents > 0 ? `${b.metrics.completeEvents} closed` : "No results yet",
      pctB: headB != null && maxHead > 0 ? (headB / maxHead) * 100 : 0,
      warnB: false,
      foot: <WinnerPill aVal={headA} bVal={headB} higherBetter={false} describe={(d) => `${unitMoney(d)} cheaper`} />,
    },
    {
      title: "Margin to date",
      valA: a.metrics.cost > 0 ? pct(a.metrics.profitMargin) : DASH,
      subA: a.metrics.cost > 0 ? `${money(a.metrics.profit)} profit` : `Planned ${pct(plannedMargin(a))}`,
      pctA: a.metrics.cost > 0 ? clamp((a.metrics.profitMargin ?? 0) * 100, 0, 100) : 0,
      warnA: a.metrics.profit < 0,
      valB: b.metrics.cost > 0 ? pct(b.metrics.profitMargin) : DASH,
      subB: b.metrics.cost > 0 ? `${money(b.metrics.profit)} profit` : `Planned ${pct(plannedMargin(b))}`,
      pctB: b.metrics.cost > 0 ? clamp((b.metrics.profitMargin ?? 0) * 100, 0, 100) : 0,
      warnB: b.metrics.profit < 0,
      foot: (
        <WinnerPill
          aVal={a.metrics.cost > 0 ? a.metrics.profitMargin : null}
          bVal={b.metrics.cost > 0 ? b.metrics.profitMargin : null}
          higherBetter
          describe={(d) => `+${formatPts(d)}`}
        />
      ),
    },
  ];

  return (
    <section className="cmp-section" aria-label="Head-to-head summary">
      <div className="cmp-section-head">
        <h2>Head-to-head summary</h2>
        <span className="small muted">
          {sameGoal
            ? `Both campaigns target ${GOAL_LABEL[a.primary_goal].toLowerCase()}`
            : `Different goals (A: ${GOAL_LABEL[a.primary_goal].toLowerCase()}, B: ${GOAL_LABEL[b.primary_goal].toLowerCase()}) — comparing shared cost per interaction`}
        </span>
      </div>
      <div className="cmp-hero">
        {cards.map((c) => (
          <div key={c.title} className="cmp-card">
            <div className="cmp-hero-title">{c.title}</div>
            <div className="cmp-hero-rows">
              <div className="cmp-hero-row">
                <div className="cmp-hero-line">
                  <span className="cmp-hero-val" data-warn={c.warnA || undefined}>
                    <span className="cmp-swatch" style={{ background: slotColor(0) }} aria-hidden="true" />
                    {c.valA}
                  </span>
                  <span className="cmp-hero-sub" title={c.subA}>
                    {c.subA}
                  </span>
                </div>
                <div className="cmp-track" aria-hidden="true">
                  <div className="cmp-track-fill" data-warn={c.warnA || undefined} style={{ width: `${c.pctA}%`, background: c.warnA ? undefined : slotColor(0) }} />
                </div>
              </div>
              <div className="cmp-hero-row">
                <div className="cmp-hero-line">
                  <span className="cmp-hero-val" data-warn={c.warnB || undefined}>
                    <span className="cmp-swatch" style={{ background: slotColor(1) }} aria-hidden="true" />
                    {c.valB}
                  </span>
                  <span className="cmp-hero-sub" title={c.subB}>
                    {c.subB}
                  </span>
                </div>
                <div className="cmp-track" aria-hidden="true">
                  <div className="cmp-track-fill" data-warn={c.warnB || undefined} style={{ width: `${c.pctB}%`, background: c.warnB ? undefined : slotColor(1) }} />
                </div>
              </div>
            </div>
            <div className="cmp-hero-foot">{c.foot}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ---------- 3+ Campaign Summary (Leader KPI Cards + Baseline Table) ---------- */

function MultiHeroStrip({
  campaigns,
  highlightedId,
  onHighlight,
}: {
  campaigns: CampaignSummary[];
  highlightedId: number | null;
  onHighlight: (id: number | null) => void;
}) {
  const uniqueGoals = new Set(campaigns.map((c) => c.primary_goal));
  const sameGoal = uniqueGoals.size === 1;
  const sharedGoal = campaigns[0].primary_goal;
  const headlineLabel = sameGoal ? HEADLINE_KPI_LABEL[sharedGoal] : "Cost per interaction";

  type CardSpec = {
    title: string;
    higherBetter: boolean;
    get: (c: CampaignSummary) => number | null;
    fmt: (v: number) => string;
    warn?: (c: CampaignSummary) => boolean;
    barPct: (c: CampaignSummary, v: number | null, maxVal: number) => number;
  };

  const specs: CardSpec[] = [
    {
      title: "Events complete",
      higherBetter: true,
      get: (c) => c.metrics.completion,
      fmt: (v) => pct(v),
      barPct: (_c, v) => clamp((v ?? 0) * 100, 0, 100),
    },
    {
      title: "Budget used",
      higherBetter: false,
      get: (c) => c.metrics.budgetUtilization,
      fmt: (v) => pct(v),
      warn: (c) => c.cost_budget > 0 && c.metrics.cost > c.cost_budget,
      barPct: (_c, v, maxVal) => (v != null && maxVal > 0 ? clamp((v / Math.max(1, maxVal)) * 100, 0, 100) : 0),
    },
    {
      title: headlineLabel,
      higherBetter: false,
      get: (c) => (sameGoal ? c.metrics.headline : c.metrics.costPerInteraction),
      fmt: (v) => unitMoney(v),
      barPct: (_c, v, maxVal) => (v != null && maxVal > 0 ? clamp((v / maxVal) * 100, 0, 100) : 0),
    },
    {
      title: "Margin to date",
      higherBetter: true,
      get: (c) => (c.metrics.cost > 0 ? c.metrics.profitMargin : null),
      fmt: (v) => pct(v),
      warn: (c) => c.metrics.profit < 0,
      barPct: (_c, v) => clamp((v ?? 0) * 100, 0, 100),
    },
  ];

  return (
    <section className="cmp-section" aria-label="KPI leaders">
      <div className="cmp-section-head">
        <h2>KPI leaders</h2>
        <span className="small muted">
          {sameGoal
            ? `All ${campaigns.length} campaigns target ${GOAL_LABEL[sharedGoal].toLowerCase()}`
            : `Mixed primary goals — comparing shared cost per interaction`}
        </span>
      </div>
      <div className="cmp-hero">
        {specs.map((spec) => {
          const entries = campaigns.map((c, idx) => ({ c, idx, v: spec.get(c) }));
          const valid = entries.filter((e): e is { c: CampaignSummary; idx: number; v: number } => e.v != null);
          const maxVal = valid.length > 0 ? Math.max(...valid.map((e) => e.v)) : 0;
          const minVal = valid.length > 0 ? Math.min(...valid.map((e) => e.v)) : 0;
          const allTied = valid.length >= 2 && Math.abs(maxVal - minVal) < EPS;
          const leader =
            valid.length > 0 && !allTied
              ? valid.reduce((best, e) => (spec.higherBetter ? (e.v > best.v ? e : best) : e.v < best.v ? e : best))
              : null;

          const ranked = [...entries].sort((x, y) => {
            if (x.v == null && y.v == null) return x.idx - y.idx;
            if (x.v == null) return 1;
            if (y.v == null) return -1;
            return spec.higherBetter ? y.v - x.v : x.v - y.v;
          });

          return (
            <div key={spec.title} className="cmp-card">
              <div className="cmp-leader-head">
                <div className="cmp-hero-title">{spec.title}</div>
                {leader ? (
                  <div className="cmp-leader-top">
                    <span className="cmp-swatch" data-shape="dot" style={{ background: slotColor(leader.idx) }} aria-hidden="true" />
                    <span className="cmp-leader-val">{spec.fmt(leader.v)}</span>
                    <span className="cmp-leader-name" title={leader.c.name}>
                      {leader.c.name}
                    </span>
                  </div>
                ) : (
                  <div className="cmp-leader-top">
                    <span className="cmp-leader-val muted">{valid.length > 0 ? spec.fmt(valid[0].v) : DASH}</span>
                    <span className="cmp-leader-name">{valid.length > 0 ? "Tied" : "No data yet"}</span>
                  </div>
                )}
              </div>

              <div className="cmp-mini-list">
                {ranked.map(({ c, idx, v }) => {
                  const warn = spec.warn?.(c) ?? false;
                  const isDimmed = highlightedId != null && highlightedId !== c.id;
                  return (
                    <div
                      key={c.id}
                      className="cmp-mini-row"
                      data-dimmed={isDimmed || undefined}
                      onMouseEnter={() => onHighlight(c.id)}
                      onMouseLeave={() => onHighlight(null)}
                    >
                      <div className="cmp-mini-line">
                        <span className="cmp-mini-name">
                          <span className="cmp-swatch" data-shape="dot" style={{ background: slotColor(idx) }} aria-hidden="true" />
                          <span>{c.name}</span>
                        </span>
                        <span className="cmp-mini-val" data-warn={warn || undefined}>
                          {v != null ? spec.fmt(v) : DASH}
                        </span>
                      </div>
                      <div className="cmp-track cmp-track-thin" aria-hidden="true">
                        <div
                          className="cmp-track-fill"
                          data-warn={warn || undefined}
                          style={{ width: `${spec.barPct(c, v, maxVal)}%`, background: warn ? undefined : slotColor(idx) }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="cmp-hero-foot">
                <span className="small muted tabular">
                  {valid.length < 2 ? "Not enough data" : allTied ? "All tied" : `Spread: ${spec.fmt(minVal)} – ${spec.fmt(maxVal)}`}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ---------- Shared Row Definitions ---------- */

type BreakdownRow = {
  label: string;
  render: (c: CampaignSummary) => ReactNode;
  num?: (c: CampaignSummary) => number | null;
  warn?: (c: CampaignSummary) => boolean;
  higherBetter?: boolean | null;
  diffFmt?: (absDiff: number) => string;
  /** Formats winning side advantage for 2-campaign view, e.g. "5 fewer". */
  winText?: (absDiff: number) => string;
  /** Formats signed delta vs baseline for 3+ view (diff = value - baseline). */
  signedDelta?: (diff: number) => string;
};

const BREAKDOWN_GROUPS: { title: string; rows: BreakdownRow[] }[] = [
  {
    title: "Campaign",
    rows: [
      { label: "Client", render: (c) => c.client_name },
      { label: "Status", render: (c) => <CampaignStatusBadge status={c.status} /> },
      { label: "Dates", render: (c) => dateSpan(c.start_date, c.end_date) },
      { label: "Primary goal", render: (c) => GOAL_LABEL[c.primary_goal] },
    ],
  },
  {
    title: "Progress",
    rows: [
      {
        label: "Events complete",
        render: (c) => `${c.metrics.completeEvents} of ${c.metrics.plannedEvents} (${pct(c.metrics.completion)})`,
        num: (c) => c.metrics.completion,
        higherBetter: true,
        winText: (d) => `+${formatPts(d)}`,
        signedDelta: (d) => `${d > 0 ? "+" : "−"}${formatPts(Math.abs(d))}`,
      },
      {
        label: "Stores confirmed",
        render: (c) => pct(c.metrics.confirmationRate),
        num: (c) => c.metrics.confirmationRate,
        higherBetter: true,
        winText: (d) => `+${formatPts(d)}`,
        signedDelta: (d) => `${d > 0 ? "+" : "−"}${formatPts(Math.abs(d))}`,
      },
    ],
  },
  {
    title: "Money",
    rows: [
      {
        label: "Client pays",
        render: (c) => money(c.client_pays),
        num: (c) => c.client_pays,
        higherBetter: true,
        winText: (d) => `+${money(d)}`,
        signedDelta: (d) => `${d > 0 ? "+" : "−"}${money(Math.abs(d))}`,
      },
      {
        label: "Cost budget",
        render: (c) => money(c.cost_budget),
        num: (c) => c.cost_budget,
        higherBetter: null,
        diffFmt: money,
        signedDelta: (d) => `${d > 0 ? "+" : "−"}${money(Math.abs(d))}`,
      },
      {
        label: "Cost so far",
        render: (c) => money(c.metrics.cost),
        num: (c) => c.metrics.cost,
        higherBetter: false,
        winText: (d) => `${money(d)} less`,
        signedDelta: (d) => `${d > 0 ? "+" : "−"}${money(Math.abs(d))}`,
      },
      {
        label: "Budget used",
        render: (c) => <Over when={c.cost_budget > 0 && c.metrics.cost > c.cost_budget}>{pct(c.metrics.budgetUtilization)}</Over>,
        num: (c) => c.metrics.budgetUtilization,
        warn: (c) => c.cost_budget > 0 && c.metrics.cost > c.cost_budget,
        higherBetter: false,
        winText: (d) => `${formatPts(d)} lower`,
        signedDelta: (d) => `${d > 0 ? "+" : "−"}${formatPts(Math.abs(d))}`,
      },
      {
        label: "Events over budget",
        render: overCountCell,
        num: (c) => c.metrics.eventsOverBudget,
        warn: (c) => c.metrics.eventsOverBudget > 0,
        higherBetter: false,
        winText: (d) => `${num(d)} fewer`,
        signedDelta: (d) => `${d > 0 ? "+" : "−"}${num(Math.abs(d))}`,
      },
      {
        label: "Labour share of cost",
        render: (c) => pct(c.metrics.labourPct),
        num: (c) => c.metrics.labourPct,
        higherBetter: null,
        diffFmt: formatPts,
        signedDelta: (d) => `${d > 0 ? "+" : "−"}${formatPts(Math.abs(d))}`,
      },
      {
        label: "Margin to date",
        render: (c) => (c.metrics.cost > 0 ? pct(c.metrics.profitMargin) : DASH),
        num: (c) => (c.metrics.cost > 0 ? c.metrics.profitMargin : null),
        higherBetter: true,
        winText: (d) => `+${formatPts(d)}`,
        signedDelta: (d) => `${d > 0 ? "+" : "−"}${formatPts(Math.abs(d))}`,
      },
    ],
  },
  {
    title: "Results",
    rows: [
      {
        label: "Interactions",
        render: (c) => num(c.metrics.results.interactions),
        num: (c) => c.metrics.results.interactions,
        higherBetter: true,
        winText: (d) => `+${num(d)}`,
        signedDelta: (d) => `${d > 0 ? "+" : "−"}${num(Math.abs(d))}`,
      },
      {
        label: "Samples",
        render: (c) => num(c.metrics.results.samples),
        num: (c) => c.metrics.results.samples,
        higherBetter: true,
        winText: (d) => `+${num(d)}`,
        signedDelta: (d) => `${d > 0 ? "+" : "−"}${num(Math.abs(d))}`,
      },
      {
        label: "Leads",
        render: (c) => num(c.metrics.results.leads),
        num: (c) => c.metrics.results.leads,
        higherBetter: true,
        winText: (d) => `+${num(d)}`,
        signedDelta: (d) => `${d > 0 ? "+" : "−"}${num(Math.abs(d))}`,
      },
    ],
  },
  {
    title: "Unit cost",
    rows: [
      {
        label: "Cost per interaction",
        render: (c) => unitMoney(c.metrics.costPerInteraction),
        num: (c) => c.metrics.costPerInteraction,
        higherBetter: false,
        winText: (d) => `${unitMoney(d)} less`,
        signedDelta: (d) => `${d > 0 ? "+" : "−"}${unitMoney(Math.abs(d))}`,
      },
      {
        label: "Cost per sample",
        render: (c) => unitMoney(c.metrics.costPerSample),
        num: (c) => c.metrics.costPerSample,
        higherBetter: false,
        winText: (d) => `${unitMoney(d)} less`,
        signedDelta: (d) => `${d > 0 ? "+" : "−"}${unitMoney(Math.abs(d))}`,
      },
      {
        label: "Cost per lead",
        render: (c) => unitMoney(c.metrics.costPerLead),
        num: (c) => c.metrics.costPerLead,
        higherBetter: false,
        winText: (d) => `${unitMoney(d)} less`,
        signedDelta: (d) => `${d > 0 ? "+" : "−"}${unitMoney(Math.abs(d))}`,
      },
    ],
  },
];

/* ---------- 2-Campaign Butterfly Breakdown Table ---------- */

function PairBreakdownTable({ a, b }: { a: CampaignSummary; b: CampaignSummary }) {
  const [showBars, setShowBars] = useState(true);
  const colSpan = showBars ? 5 : 4;

  return (
    <section className="cmp-table-card" aria-label="Detailed campaign comparison">
      <div className="cmp-table-head">
        <div className="cmp-heading-with-tip">
          <h3>Full breakdown</h3>
          <Tooltip>
            <TooltipTrigger
              render={
                <button type="button" className="cmp-info-trigger" aria-label="About full breakdown">
                  <InfoIcon aria-hidden="true" />
                </button>
              }
            />
            <TooltipContent side="right">
              Compares every metric line by line, highlighting the stronger campaign and exact difference on each row.
            </TooltipContent>
          </Tooltip>
        </div>
        <Checkbox label="Show inline butterfly bars" checked={showBars} onChange={(e) => setShowBars(e.currentTarget.checked)} />
      </div>
      <div className="cmp-table-wrap" tabIndex={0} role="region" aria-label="Campaign comparison">
        <table className="cmp-table">
          <thead>
            <tr>
              <th scope="col" className="text-left">
                Metric
              </th>
              <th scope="col" className="cmp-cell-a">
                <span className="cmp-th-camp">
                  <span className="cmp-swatch" style={{ background: slotColor(0) }} aria-hidden="true" />
                  <Link to={`/campaigns/${a.id}`}>{a.name}</Link>
                </span>
              </th>
              {showBars && (
                <th scope="col" className="cmp-col-bars">
                  Side-by-side
                </th>
              )}
              <th scope="col" className="cmp-cell-b">
                <span className="cmp-th-camp">
                  <span className="cmp-swatch" style={{ background: slotColor(1) }} aria-hidden="true" />
                  <Link to={`/campaigns/${b.id}`}>{b.name}</Link>
                </span>
              </th>
              <th scope="col" className="cmp-cell-delta">
                Delta
              </th>
            </tr>
          </thead>
          <tbody>
            {BREAKDOWN_GROUPS.map((g) => (
              <Fragment key={g.title}>
                <tr className="cmp-group-row">
                  <th scope="colgroup" colSpan={colSpan}>
                    {g.title}
                  </th>
                </tr>
                {g.rows.map((r) => {
                  const numA = r.num?.(a) ?? null;
                  const numB = r.num?.(b) ?? null;
                  const warnA = r.warn?.(a) ?? false;
                  const warnB = r.warn?.(b) ?? false;
                  const both = numA != null && numB != null;
                  const diff = both ? numA - numB : null;
                  const tied = diff != null && Math.abs(diff) < EPS;
                  const aWins = diff != null && !tied && r.higherBetter != null ? (r.higherBetter ? diff > 0 : diff < 0) : false;
                  const bWins = diff != null && !tied && r.higherBetter != null ? !aWins : false;

                  let deltaNode: ReactNode = <span className="muted">{DASH}</span>;
                  if (both && (r.winText || r.diffFmt)) {
                    if (tied) {
                      deltaNode = <span className="muted">{r.higherBetter == null ? "Same" : "Tied"}</span>;
                    } else if (r.higherBetter == null && r.diffFmt) {
                      deltaNode = <span className="muted">Δ {r.diffFmt(Math.abs(diff!))}</span>;
                    } else if (r.winText) {
                      deltaNode = (
                        <span className="cmp-delta-tag">
                          <span className="cmp-swatch" data-shape="dot" style={{ background: slotColor(aWins ? 0 : 1) }} aria-hidden="true" />
                          <span>
                            {aWins ? "A" : "B"} · {r.winText(Math.abs(diff!))}
                          </span>
                        </span>
                      );
                    }
                  }

                  const magA = Math.max(0, numA ?? 0);
                  const magB = Math.max(0, numB ?? 0);
                  const maxMag = Math.max(magA, magB);
                  const muteA = warnA ? (warnB ? aWins : false) : bWins;
                  const muteB = warnB ? (warnA ? bWins : false) : aWins;

                  return (
                    <tr key={r.label}>
                      <th scope="row">{r.label}</th>
                      <td className={aWins ? "cmp-cell-a cmp-cell-win" : "cmp-cell-a"}>{r.render(a)}</td>
                      {showBars && (
                        <td className="cmp-col-bars" aria-hidden="true">
                          {r.num && maxMag > 0 && (
                            <div className="cmp-butterfly">
                              <div className="cmp-butterfly-half" data-side="a">
                                <div
                                  className="cmp-butterfly-fill"
                                  data-warn={warnA || undefined}
                                  data-muted={muteA || undefined}
                                  style={{ width: `${(magA / maxMag) * 100}%`, background: warnA ? undefined : slotColor(0) }}
                                />
                              </div>
                              <div className="cmp-butterfly-spine" />
                              <div className="cmp-butterfly-half" data-side="b">
                                <div
                                  className="cmp-butterfly-fill"
                                  data-warn={warnB || undefined}
                                  data-muted={muteB || undefined}
                                  style={{ width: `${(magB / maxMag) * 100}%`, background: warnB ? undefined : slotColor(1) }}
                                />
                              </div>
                            </div>
                          )}
                        </td>
                      )}
                      <td className={bWins ? "cmp-cell-b cmp-cell-win" : "cmp-cell-b"}>{r.render(b)}</td>
                      <td className="cmp-cell-delta">{deltaNode}</td>
                    </tr>
                  );
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/* ---------- 3+ Campaign Baseline-Relative Breakdown Table ---------- */

function MultiBreakdownTable({
  campaigns,
  baselineId,
  highlightedId,
}: {
  campaigns: CampaignSummary[];
  baselineId: number | null;
  highlightedId: number | null;
}) {
  const [showBars, setShowBars] = useState(true);
  const [showDeltas, setShowDeltas] = useState(true);
  const baseline = campaigns.find((c) => c.id === baselineId) ?? campaigns[0];

  return (
    <section className="cmp-table-card" aria-label="Detailed campaign comparison">
      <div className="cmp-table-head">
        <div className="cmp-heading-with-tip">
          <h3>Full breakdown</h3>
          <Tooltip>
            <TooltipTrigger
              render={
                <button type="button" className="cmp-info-trigger" aria-label="About full breakdown">
                  <InfoIcon aria-hidden="true" />
                </button>
              }
            />
            <TooltipContent side="right">
              Compares every metric line by line, highlighting the best value per row and each campaign&apos;s difference from the pinned baseline.
            </TooltipContent>
          </Tooltip>
        </div>
        <div className="cmp-table-toggles">
          <Checkbox label="Show inline bars" checked={showBars} onChange={(e) => setShowBars(e.currentTarget.checked)} />
          <Checkbox label="Delta vs baseline" checked={showDeltas} onChange={(e) => setShowDeltas(e.currentTarget.checked)} />
        </div>
      </div>
      <div className="cmp-table-wrap" tabIndex={0} role="region" aria-label="Campaign comparison">
        <table className="cmp-table cmp-table-multi table-sticky">
          <thead>
            <tr>
              <th scope="col" className="text-left">
                Metric
              </th>
              {campaigns.map((c, idx) => (
                <th key={c.id} scope="col" className="cmp-multi-col" data-highlighted={highlightedId === c.id || undefined}>
                  <span className="cmp-th-camp">
                    <span className="cmp-swatch" style={{ background: slotColor(idx) }} aria-hidden="true" />
                    <Link to={`/campaigns/${c.id}`}>{c.name}</Link>
                    {c.id === baseline.id && <Badge tone="faint">Baseline</Badge>}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {BREAKDOWN_GROUPS.map((g) => (
              <Fragment key={g.title}>
                <tr className="cmp-group-row">
                  <th scope="colgroup" colSpan={campaigns.length + 1}>
                    {g.title}
                  </th>
                </tr>
                {g.rows.map((r) => {
                  const vals = campaigns.map((c) => r.num?.(c) ?? null);
                  const validVals = vals.filter((v): v is number => v != null);
                  const maxMag = validVals.length > 0 ? Math.max(...validVals.map((v) => Math.max(0, v))) : 0;
                  const minVal = validVals.length > 0 ? Math.min(...validVals) : null;
                  const maxVal = validVals.length > 0 ? Math.max(...validVals) : null;
                  const allTied = minVal != null && maxVal != null && Math.abs(maxVal - minVal) < EPS;
                  const bestVal =
                    r.higherBetter != null && validVals.length >= 2 && !allTied
                      ? r.higherBetter
                        ? maxVal
                        : minVal
                      : null;
                  const baseVal = r.num?.(baseline) ?? null;

                  return (
                    <tr key={r.label}>
                      <th scope="row">{r.label}</th>
                      {campaigns.map((c, idx) => {
                        const v = vals[idx];
                        const warn = r.warn?.(c) ?? false;
                        const isBest = bestVal != null && v != null && Math.abs(v - bestVal) < EPS;
                        const isBase = c.id === baseline.id;
                        const diff = !isBase && v != null && baseVal != null ? v - baseVal : null;
                        const hasDelta = showDeltas && diff != null && r.signedDelta != null;
                        const deltaGood =
                          diff != null && Math.abs(diff) >= EPS && r.higherBetter != null
                            ? r.higherBetter
                              ? diff > 0
                              : diff < 0
                            : null;
                        const barW = v != null && maxMag > 0 ? clamp((Math.max(0, v) / maxMag) * 100, 0, 100) : 0;

                        return (
                          <td
                            key={c.id}
                            className="cmp-multi-cell"
                            data-best={isBest || undefined}
                            data-highlighted={highlightedId === c.id || undefined}
                            style={isBest ? { background: slotBg(idx) } : undefined}
                          >
                            <div className="cmp-multi-val-line">
                              <span className={isBest ? "cmp-cell-win" : undefined}>{r.render(c)}</span>
                              {hasDelta && (
                                <span
                                  className="cmp-base-delta"
                                  data-sentiment={deltaGood === true ? "good" : deltaGood === false ? "bad" : undefined}
                                >
                                  {Math.abs(diff!) < EPS ? "Same" : r.signedDelta!(diff!)}
                                </span>
                              )}
                            </div>
                            {showBars && r.num && maxMag > 0 && (
                              <div className="cmp-spark-track" aria-hidden="true">
                                <div
                                  className="cmp-spark-fill"
                                  data-warn={warn || undefined}
                                  data-muted={!isBest && !warn && bestVal != null ? true : undefined}
                                  style={{ width: `${barW}%`, background: warn ? undefined : slotColor(idx) }}
                                />
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function SummaryTab({
  campaigns,
  baselineId,
  highlightedId,
  onHighlight,
}: {
  campaigns: CampaignSummary[];
  baselineId: number | null;
  highlightedId: number | null;
  onHighlight: (id: number | null) => void;
}) {
  if (campaigns.length === 2) {
    return (
      <>
        <PairHeroStrip a={campaigns[0]} b={campaigns[1]} />
        <PairBreakdownTable a={campaigns[0]} b={campaigns[1]} />
      </>
    );
  }
  return (
    <>
      <MultiHeroStrip campaigns={campaigns} highlightedId={highlightedId} onHighlight={onHighlight} />
      <MultiBreakdownTable campaigns={campaigns} baselineId={baselineId} highlightedId={highlightedId} />
    </>
  );
}
