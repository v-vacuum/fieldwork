import { Fragment, type ReactNode, useState } from "react";
import { Link } from "react-router";
import type { CampaignSummary } from "../../../shared/api.ts";
import { COST_CATEGORIES, COST_CATEGORY_LABEL, type CostCategory, GOAL_LABEL, HEADLINE_KPI_LABEL } from "../../../shared/domain.ts";
import { DASH, money, num, pct, unitMoney } from "../../format.ts";
import { Checkbox } from "../../ui/controls.tsx";
import { CampaignStatusBadge } from "../../ui/data.tsx";
import { AlertIcon } from "../../ui/icons.tsx";
import { SegmentedControl } from "../../ui/SegmentedControl.tsx";
import { ATTENTION_TONE } from "../../ui/tones.ts";
import { dateSpan } from "../campaign/dates.ts";
import { plannedMargin } from "../campaign/Figures.tsx";

const CAT_COLOR: Record<CostCategory, string> = {
  labour: "var(--cmp-cat-labour)",
  travel: "var(--cmp-cat-travel)",
  materials: "var(--cmp-cat-materials)",
  vendor: "var(--cmp-cat-vendor)",
  other: "var(--cmp-cat-other)",
};

const EPS = 1e-6;

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

function formatPts(diff: number) {
  const pts = Math.round(diff * 100);
  return `${pts} ${pts === 1 ? "pt" : "pts"}`;
}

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
      <span className="cmp-swatch" data-side={aWins ? "a" : "b"} data-shape="dot" aria-hidden="true" />
      <span>
        {aWins ? "A" : "B"} {describe(Math.abs(diff))}
      </span>
    </span>
  );
}

/* 1. Head-to-head Hero KPI Strip */

function HeroStrip({ a, b }: { a: CampaignSummary; b: CampaignSummary }) {
  const sameGoal = a.primary_goal === b.primary_goal;
  const headlineLabel = sameGoal ? HEADLINE_KPI_LABEL[a.primary_goal] : "Cost per interaction";
  const headA = sameGoal ? a.metrics.headline : a.metrics.costPerInteraction;
  const headB = sameGoal ? b.metrics.headline : b.metrics.costPerInteraction;
  const maxHead = Math.max(headA ?? 0, headB ?? 0);

  const overA = a.cost_budget > 0 && a.metrics.cost > a.cost_budget;
  const overB = b.cost_budget > 0 && b.metrics.cost > b.cost_budget;

  const cards: {
    title: string;
    valA: string;
    subA: string;
    pctA: number;
    warnA?: boolean;
    valB: string;
    subB: string;
    pctB: number;
    warnB?: boolean;
    foot: ReactNode;
  }[] = [
    {
      title: "Events complete",
      valA: `${a.metrics.completeEvents}/${a.metrics.plannedEvents}`,
      subA: pct(a.metrics.completion),
      pctA: clamp((a.metrics.completion ?? 0) * 100, 0, 100),
      valB: `${b.metrics.completeEvents}/${b.metrics.plannedEvents}`,
      subB: pct(b.metrics.completion),
      pctB: clamp((b.metrics.completion ?? 0) * 100, 0, 100),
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
      valB: unitMoney(headB),
      subB: b.metrics.completeEvents > 0 ? `${b.metrics.completeEvents} closed` : "No results yet",
      pctB: headB != null && maxHead > 0 ? (headB / maxHead) * 100 : 0,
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
                    <span className="cmp-swatch" data-side="a" aria-hidden="true" />
                    {c.valA}
                  </span>
                  <span className="cmp-hero-sub" title={c.subA}>
                    {c.subA}
                  </span>
                </div>
                <div className="cmp-track" aria-hidden="true">
                  <div className="cmp-track-fill" data-side="a" data-warn={c.warnA || undefined} style={{ width: `${c.pctA}%` }} />
                </div>
              </div>
              <div className="cmp-hero-row">
                <div className="cmp-hero-line">
                  <span className="cmp-hero-val" data-warn={c.warnB || undefined}>
                    <span className="cmp-swatch" data-side="b" aria-hidden="true" />
                    {c.valB}
                  </span>
                  <span className="cmp-hero-sub" title={c.subB}>
                    {c.subB}
                  </span>
                </div>
                <div className="cmp-track" aria-hidden="true">
                  <div className="cmp-track-fill" data-side="b" data-warn={c.warnB || undefined} style={{ width: `${c.pctB}%` }} />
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

/* 2a. Cost Mix & Margin Panel */

function CostMixPanel({ a, b }: { a: CampaignSummary; b: CampaignSummary }) {
  const [mode, setMode] = useState<"pct" | "abs">("pct");
  const maxCost = Math.max(a.metrics.cost, b.metrics.cost, 1);
  const maxPays = Math.max(a.client_pays, b.client_pays, a.metrics.cost, b.metrics.cost, 1);

  const renderCategoryBar = (c: CampaignSummary, side: "a" | "b") => {
    const total = c.metrics.cost;
    const widthPct = mode === "abs" ? (total / maxCost) * 100 : 100;
    return (
      <div className="cmp-bar-block">
        <div className="cmp-bar-head">
          <span className="cmp-bar-name">
            <span className="cmp-swatch" data-side={side} aria-hidden="true" />
            {c.name}
          </span>
          <span className="cmp-bar-meta">{money(total)} total</span>
        </div>
        {total <= 0 ? (
          <div className="cmp-stacked-empty">No spend recorded yet</div>
        ) : (
          <div className="cmp-stacked-track" role="img" aria-label={`${c.name} cost breakdown`}>
            <div className="cmp-stacked-inner" style={{ width: `${widthPct}%` }}>
              {COST_CATEGORIES.map((cat) => {
                const val = c.metrics.breakdown[cat];
                if (val <= 0) return null;
                const share = (val / total) * 100;
                return (
                  <div
                    key={cat}
                    className="cmp-stacked-seg"
                    style={{ width: `${share}%`, background: CAT_COLOR[cat] }}
                    title={`${COST_CATEGORY_LABEL[cat]}: ${money(val)} (${Math.round(share)}%)`}
                  >
                    {share >= 13 && widthPct >= 35 ? `${Math.round(share)}%` : null}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderMarginBar = (c: CampaignSummary, side: "a" | "b") => {
    const over = c.cost_budget > 0 && c.metrics.cost > c.cost_budget;
    const costW = clamp((c.metrics.cost / maxPays) * 100, 0, 100);
    const profitW = c.metrics.profit > 0 ? clamp((c.metrics.profit / maxPays) * 100, 0, 100 - costW) : 0;
    const capPos = c.cost_budget > 0 ? clamp((c.cost_budget / maxPays) * 100, 0, 100) : null;
    return (
      <div className="cmp-bar-block">
        <div className="cmp-bar-head">
          <span className="cmp-bar-name">
            <span className="cmp-swatch" data-side={side} aria-hidden="true" />
            {c.name}
          </span>
          <span className="cmp-bar-meta" data-warn={over || c.metrics.profit < 0 || undefined}>
            {money(c.metrics.cost)} cost · {money(c.metrics.profit)} margin{over ? " (over cap)" : ""}
          </span>
        </div>
        <div
          className="cmp-margin-track"
          role="img"
          aria-label={`${c.name}: ${money(c.metrics.cost)} cost against ${money(c.cost_budget)} budget and ${money(c.client_pays)} client fee`}
        >
          <div className="cmp-margin-cost" data-warn={over || undefined} style={{ width: `${costW}%` }} title={`Cost so far: ${money(c.metrics.cost)}`} />
          <div className="cmp-margin-profit" style={{ width: `${profitW}%` }} title={`Profit to date: ${money(c.metrics.profit)}`} />
          {capPos != null && <div className="cmp-cap-line" style={{ left: `${capPos}%` }} title={`Cost budget: ${money(c.cost_budget)}`} />}
        </div>
      </div>
    );
  };

  return (
    <div className="cmp-panel">
      <div className="cmp-panel-head">
        <div className="cmp-panel-title">
          <h3>Cost mix &amp; margin</h3>
          <span className="small muted">Spend by category and cost vs. budget cap</span>
        </div>
        <SegmentedControl
          label="Cost mix scale"
          value={mode}
          onChange={setMode}
          segments={[
            { value: "pct", label: "% share" },
            { value: "abs", label: "$ spend" },
          ]}
        />
      </div>

      <div className="cmp-mix-group">
        <div className="cmp-legend">
          {COST_CATEGORIES.map((cat) => (
            <span key={cat} className="cmp-legend-item">
              <span className="cmp-swatch" style={{ background: CAT_COLOR[cat] }} aria-hidden="true" />
              {COST_CATEGORY_LABEL[cat]}
            </span>
          ))}
        </div>
        {renderCategoryBar(a, "a")}
        {renderCategoryBar(b, "b")}
      </div>

      <div className="cmp-mix-group cmp-mix-divider">
        <div className="cmp-bar-head">
          <span className="bold">Client pays → Cost vs. Budget cap → Profit</span>
          <span className="muted">Dashed line = cost budget</span>
        </div>
        {renderMarginBar(a, "a")}
        {renderMarginBar(b, "b")}
      </div>
    </div>
  );
}

/* 2b. Dumbbell Plot Panel (Rates & Unit Economics) */

type DumbbellMetric = {
  label: string;
  a: number | null;
  b: number | null;
  min: number;
  max: number;
  fmt: (v: number) => string;
  diffFmt: (d: number) => string;
  higherBetter: boolean;
  ref?: { value: number; label: string };
};

function DumbbellPanel({ a, b }: { a: CampaignSummary; b: CampaignSummary }) {
  const budgetMax = Math.max(1.25, (a.metrics.budgetUtilization ?? 0) * 1.1, (b.metrics.budgetUtilization ?? 0) * 1.1);
  const marginA = a.metrics.cost > 0 ? a.metrics.profitMargin : null;
  const marginB = b.metrics.cost > 0 ? b.metrics.profitMargin : null;
  const marginMin = Math.min(0, marginA ?? 0, marginB ?? 0);
  const marginMax = Math.max(0.6, (marginA ?? 0) * 1.15, (marginB ?? 0) * 1.15);

  const unitMax = (x: number | null, y: number | null, floor: number) => Math.max(floor, (x ?? 0) * 1.15, (y ?? 0) * 1.15);

  const metrics: DumbbellMetric[] = [
    {
      label: "Events complete",
      a: a.metrics.completion,
      b: b.metrics.completion,
      min: 0,
      max: 1,
      fmt: (v) => pct(v),
      diffFmt: formatPts,
      higherBetter: true,
    },
    {
      label: "Stores confirmed",
      a: a.metrics.confirmationRate,
      b: b.metrics.confirmationRate,
      min: 0,
      max: 1,
      fmt: (v) => pct(v),
      diffFmt: formatPts,
      higherBetter: true,
    },
    {
      label: "Budget used",
      a: a.metrics.budgetUtilization,
      b: b.metrics.budgetUtilization,
      min: 0,
      max: budgetMax,
      fmt: (v) => pct(v),
      diffFmt: formatPts,
      higherBetter: false,
      ref: { value: 1, label: "100% budget cap" },
    },
    {
      label: "Margin to date",
      a: marginA,
      b: marginB,
      min: marginMin,
      max: marginMax,
      fmt: (v) => pct(v),
      diffFmt: formatPts,
      higherBetter: true,
      ref: marginMin < 0 ? { value: 0, label: "0% breakeven" } : undefined,
    },
    {
      label: "Cost / interaction",
      a: a.metrics.costPerInteraction,
      b: b.metrics.costPerInteraction,
      min: 0,
      max: unitMax(a.metrics.costPerInteraction, b.metrics.costPerInteraction, 5),
      fmt: (v) => unitMoney(v),
      diffFmt: (d) => unitMoney(d),
      higherBetter: false,
    },
    {
      label: "Cost / sample",
      a: a.metrics.costPerSample,
      b: b.metrics.costPerSample,
      min: 0,
      max: unitMax(a.metrics.costPerSample, b.metrics.costPerSample, 5),
      fmt: (v) => unitMoney(v),
      diffFmt: (d) => unitMoney(d),
      higherBetter: false,
    },
    {
      label: "Cost / lead",
      a: a.metrics.costPerLead,
      b: b.metrics.costPerLead,
      min: 0,
      max: unitMax(a.metrics.costPerLead, b.metrics.costPerLead, 50),
      fmt: (v) => unitMoney(v),
      diffFmt: (d) => unitMoney(d),
      higherBetter: false,
    },
  ];

  return (
    <div className="cmp-panel">
      <div className="cmp-panel-head">
        <div className="cmp-panel-title">
          <h3>Rates &amp; unit economics</h3>
          <span className="small muted">Spread between campaigns on shared scales</span>
        </div>
        <div className="cmp-legend">
          <span className="cmp-legend-item">
            <span className="cmp-swatch" data-side="a" data-shape="dot" aria-hidden="true" />A
          </span>
          <span className="cmp-legend-item">
            <span className="cmp-swatch" data-side="b" data-shape="dot" aria-hidden="true" />B
          </span>
        </div>
      </div>

      <div className="cmp-dumbbells">
        {metrics.map((m) => {
          const span = m.max - m.min || 1;
          const pos = (v: number) => clamp(((v - m.min) / span) * 100, 3, 97);
          const pa = m.a != null ? pos(m.a) : null;
          const pb = m.b != null ? pos(m.b) : null;
          const refPos = m.ref ? pos(m.ref.value) : null;
          const both = m.a != null && m.b != null && pa != null && pb != null;
          const diff = both ? m.a! - m.b! : null;
          const tied = diff != null && Math.abs(diff) < EPS;
          const aWins = diff != null && !tied ? (m.higherBetter ? diff > 0 : diff < 0) : null;

          return (
            <div key={m.label} className="cmp-dumbbell-row">
              <div className="cmp-dumbbell-label">
                <span className="cmp-dumbbell-name">{m.label}</span>
                <span className="cmp-dumbbell-vals">
                  {m.a != null ? m.fmt(m.a) : DASH} vs {m.b != null ? m.fmt(m.b) : DASH}
                </span>
              </div>

              <div className="cmp-dumbbell-track" aria-hidden="true">
                <div className="cmp-dumbbell-rail" />
                {refPos != null && <div className="cmp-dumbbell-ref" style={{ left: `${refPos}%` }} title={m.ref?.label} />}
                {both && !tied && (
                  <div
                    className="cmp-dumbbell-span"
                    data-side={aWins ? "a" : "b"}
                    style={{ left: `${Math.min(pa!, pb!)}%`, width: `${Math.abs(pa! - pb!)}%` }}
                  />
                )}
                {pa != null && <div className="cmp-dumbbell-dot" data-side="a" style={{ left: `${pa}%` }} title={`A (${a.name}): ${m.fmt(m.a!)}`} />}
                {pb != null && <div className="cmp-dumbbell-dot" data-side="b" style={{ left: `${pb}%` }} title={`B (${b.name}): ${m.fmt(m.b!)}`} />}
              </div>

              <div className="cmp-dumbbell-delta">
                {!both ? (
                  <span className="muted">{DASH}</span>
                ) : tied ? (
                  <span className="muted">Tied</span>
                ) : (
                  <span className="cmp-delta-tag">
                    <span className="cmp-swatch" data-side={aWins ? "a" : "b"} data-shape="dot" aria-hidden="true" />
                    <span>Δ {m.diffFmt(Math.abs(diff!))}</span>
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* 3. Upgraded Full Breakdown Table with Inline Butterfly Bars */

type CompareRow = {
  label: string;
  renderA: ReactNode;
  renderB: ReactNode;
  numA?: number | null;
  numB?: number | null;
  warnA?: boolean;
  warnB?: boolean;
  higherBetter?: boolean | null;
  diffFmt?: (absDiff: number) => string;
  /** Formats the winning side's advantage unambiguously, e.g. "5 fewer" or "$1.20 less". */
  winText?: (absDiff: number) => string;
};

function FullBreakdownTable({ a, b }: { a: CampaignSummary; b: CampaignSummary }) {
  const [showBars, setShowBars] = useState(true);
  const overA = a.cost_budget > 0 && a.metrics.cost > a.cost_budget;
  const overB = b.cost_budget > 0 && b.metrics.cost > b.cost_budget;

  const overCountCell = (c: CampaignSummary) => (
    <>
      <Over when={c.metrics.eventsOverBudget > 0}>{num(c.metrics.eventsOverBudget)}</Over>
      {c.metrics.liveEvents > 0 && <span className="small muted"> of {num(c.metrics.liveEvents)}</span>}
    </>
  );

  const groups: { title: string; rows: CompareRow[] }[] = [
    {
      title: "Campaign",
      rows: [
        { label: "Client", renderA: a.client_name, renderB: b.client_name },
        { label: "Status", renderA: <CampaignStatusBadge status={a.status} />, renderB: <CampaignStatusBadge status={b.status} /> },
        { label: "Dates", renderA: dateSpan(a.start_date, a.end_date), renderB: dateSpan(b.start_date, b.end_date) },
        { label: "Primary goal", renderA: GOAL_LABEL[a.primary_goal], renderB: GOAL_LABEL[b.primary_goal] },
      ],
    },
    {
      title: "Progress",
      rows: [
        {
          label: "Events complete",
          renderA: `${a.metrics.completeEvents} of ${a.metrics.plannedEvents} (${pct(a.metrics.completion)})`,
          renderB: `${b.metrics.completeEvents} of ${b.metrics.plannedEvents} (${pct(b.metrics.completion)})`,
          numA: a.metrics.completion,
          numB: b.metrics.completion,
          higherBetter: true,
          winText: (d) => `+${formatPts(d)}`,
        },
        {
          label: "Stores confirmed",
          renderA: pct(a.metrics.confirmationRate),
          renderB: pct(b.metrics.confirmationRate),
          numA: a.metrics.confirmationRate,
          numB: b.metrics.confirmationRate,
          higherBetter: true,
          winText: (d) => `+${formatPts(d)}`,
        },
      ],
    },
    {
      title: "Money",
      rows: [
        { label: "Client pays", renderA: money(a.client_pays), renderB: money(b.client_pays), numA: a.client_pays, numB: b.client_pays, higherBetter: true, winText: (d) => `+${money(d)}` },
        { label: "Cost budget", renderA: money(a.cost_budget), renderB: money(b.cost_budget), numA: a.cost_budget, numB: b.cost_budget, higherBetter: null, diffFmt: money },
        { label: "Cost so far", renderA: money(a.metrics.cost), renderB: money(b.metrics.cost), numA: a.metrics.cost, numB: b.metrics.cost, higherBetter: false, winText: (d) => `${money(d)} less` },
        {
          label: "Budget used",
          renderA: <Over when={overA}>{pct(a.metrics.budgetUtilization)}</Over>,
          renderB: <Over when={overB}>{pct(b.metrics.budgetUtilization)}</Over>,
          numA: a.metrics.budgetUtilization,
          numB: b.metrics.budgetUtilization,
          warnA: overA,
          warnB: overB,
          higherBetter: false,
          winText: (d) => `${formatPts(d)} lower`,
        },
        {
          label: "Events over budget",
          renderA: overCountCell(a),
          renderB: overCountCell(b),
          numA: a.metrics.eventsOverBudget,
          numB: b.metrics.eventsOverBudget,
          warnA: a.metrics.eventsOverBudget > 0,
          warnB: b.metrics.eventsOverBudget > 0,
          higherBetter: false,
          winText: (d) => `${num(d)} fewer`,
        },
        {
          label: "Labour share of cost",
          renderA: pct(a.metrics.labourPct),
          renderB: pct(b.metrics.labourPct),
          numA: a.metrics.labourPct,
          numB: b.metrics.labourPct,
          higherBetter: null,
          diffFmt: formatPts,
        },
        {
          label: "Margin to date",
          renderA: a.metrics.cost > 0 ? pct(a.metrics.profitMargin) : DASH,
          renderB: b.metrics.cost > 0 ? pct(b.metrics.profitMargin) : DASH,
          numA: a.metrics.cost > 0 ? a.metrics.profitMargin : null,
          numB: b.metrics.cost > 0 ? b.metrics.profitMargin : null,
          higherBetter: true,
          winText: (d) => `+${formatPts(d)}`,
        },
      ],
    },
    {
      title: "Results",
      rows: [
        { label: "Interactions", renderA: num(a.metrics.results.interactions), renderB: num(b.metrics.results.interactions), numA: a.metrics.results.interactions, numB: b.metrics.results.interactions, higherBetter: true, winText: (d) => `+${num(d)}` },
        { label: "Samples", renderA: num(a.metrics.results.samples), renderB: num(b.metrics.results.samples), numA: a.metrics.results.samples, numB: b.metrics.results.samples, higherBetter: true, winText: (d) => `+${num(d)}` },
        { label: "Leads", renderA: num(a.metrics.results.leads), renderB: num(b.metrics.results.leads), numA: a.metrics.results.leads, numB: b.metrics.results.leads, higherBetter: true, winText: (d) => `+${num(d)}` },
      ],
    },
    {
      title: "Unit cost",
      rows: [
        { label: "Cost per interaction", renderA: unitMoney(a.metrics.costPerInteraction), renderB: unitMoney(b.metrics.costPerInteraction), numA: a.metrics.costPerInteraction, numB: b.metrics.costPerInteraction, higherBetter: false, winText: (d) => `${unitMoney(d)} less` },
        { label: "Cost per sample", renderA: unitMoney(a.metrics.costPerSample), renderB: unitMoney(b.metrics.costPerSample), numA: a.metrics.costPerSample, numB: b.metrics.costPerSample, higherBetter: false, winText: (d) => `${unitMoney(d)} less` },
        { label: "Cost per lead", renderA: unitMoney(a.metrics.costPerLead), renderB: unitMoney(b.metrics.costPerLead), numA: a.metrics.costPerLead, numB: b.metrics.costPerLead, higherBetter: false, winText: (d) => `${unitMoney(d)} less` },
      ],
    },
  ];

  const colSpan = showBars ? 5 : 4;

  return (
    <section className="cmp-table-card" aria-label="Detailed campaign comparison">
      <div className="cmp-table-head">
        <h3>Full breakdown</h3>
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
                  <span className="cmp-swatch" data-side="a" aria-hidden="true" />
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
                  <span className="cmp-swatch" data-side="b" aria-hidden="true" />
                  <Link to={`/campaigns/${b.id}`}>{b.name}</Link>
                </span>
              </th>
              <th scope="col" className="cmp-cell-delta">
                Delta
              </th>
            </tr>
          </thead>
          <tbody>
            {groups.map((g) => (
              <Fragment key={g.title}>
                <tr className="cmp-group-row">
                  <th scope="colgroup" colSpan={colSpan}>
                    {g.title}
                  </th>
                </tr>
                {g.rows.map((r) => {
                  const hasNums = r.numA !== undefined || r.numB !== undefined;
                  const both = r.numA != null && r.numB != null;
                  const diff = both ? r.numA! - r.numB! : null;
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
                          <span className="cmp-swatch" data-side={aWins ? "a" : "b"} data-shape="dot" aria-hidden="true" />
                          <span>
                            {aWins ? "A" : "B"} · {r.winText(Math.abs(diff!))}
                          </span>
                        </span>
                      );
                    }
                  }

                  const magA = Math.max(0, r.numA ?? 0);
                  const magB = Math.max(0, r.numB ?? 0);
                  const maxMag = Math.max(magA, magB);
                  // Keep warning bars prominent on the worse side rather than dimming the larger problem.
                  const muteA = r.warnA ? (r.warnB ? aWins : false) : bWins;
                  const muteB = r.warnB ? (r.warnA ? bWins : false) : aWins;

                  return (
                    <tr key={r.label}>
                      <th scope="row">{r.label}</th>
                      <td className={aWins ? "cmp-cell-a cmp-cell-win" : "cmp-cell-a"}>{r.renderA}</td>
                      {showBars && (
                        <td className="cmp-col-bars" aria-hidden="true">
                          {hasNums && maxMag > 0 && (
                            <div className="cmp-butterfly">
                              <div className="cmp-butterfly-half" data-side="a">
                                <div
                                  className="cmp-butterfly-fill"
                                  data-side="a"
                                  data-warn={r.warnA || undefined}
                                  data-muted={muteA || undefined}
                                  style={{ width: `${(magA / maxMag) * 100}%` }}
                                />
                              </div>
                              <div className="cmp-butterfly-spine" />
                              <div className="cmp-butterfly-half" data-side="b">
                                <div
                                  className="cmp-butterfly-fill"
                                  data-side="b"
                                  data-warn={r.warnB || undefined}
                                  data-muted={muteB || undefined}
                                  style={{ width: `${(magB / maxMag) * 100}%` }}
                                />
                              </div>
                            </div>
                          )}
                        </td>
                      )}
                      <td className={bWins ? "cmp-cell-b cmp-cell-win" : "cmp-cell-b"}>{r.renderB}</td>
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

export function TwoCampaignView({ a, b }: { a: CampaignSummary; b: CampaignSummary }) {
  return (
    <>
      <HeroStrip a={a} b={b} />
      <div className="cmp-grid">
        <CostMixPanel a={a} b={b} />
        <DumbbellPanel a={a} b={b} />
      </div>
      <FullBreakdownTable a={a} b={b} />
    </>
  );
}
