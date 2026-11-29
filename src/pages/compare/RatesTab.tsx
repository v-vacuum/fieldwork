import type { CampaignSummary } from "../../../shared/api.ts";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/tooltip.tsx";
import { DASH, money, num, pct, unitMoney } from "../../format.ts";
import { clamp, EPS, formatPts, slotColor } from "./palette.ts";

type RateMetric = {
  label: string;
  get: (c: CampaignSummary) => number | null;
  detail: (c: CampaignSummary) => string;
  min: number;
  max: number;
  fmt: (v: number) => string;
  diffFmt: (d: number) => string;
  higherBetter: boolean;
  ref?: { value: number; label: string };
};

export function RatesTab({
  campaigns,
  highlightedId,
  onHighlight,
}: {
  campaigns: CampaignSummary[];
  highlightedId: number | null;
  onHighlight: (id: number | null) => void;
}) {
  const isPair = campaigns.length === 2;
  const maxBudget = Math.max(1.25, ...campaigns.map((c) => (c.metrics.budgetUtilization ?? 0) * 1.1));
  const margins = campaigns.map((c) => (c.metrics.cost > 0 ? c.metrics.profitMargin : null));
  const validMargins = margins.filter((m): m is number => m != null);
  const marginMin = Math.min(0, ...validMargins);
  const marginMax = Math.max(0.6, ...validMargins.map((m) => m * 1.15));

  const unitMax = (getter: (c: CampaignSummary) => number | null, floor: number) =>
    Math.max(floor, ...campaigns.map((c) => (getter(c) ?? 0) * 1.15));

  const metrics: RateMetric[] = [
    {
      label: "Events complete",
      get: (c) => c.metrics.completion,
      detail: (c) => `${c.metrics.completeEvents} of ${c.metrics.plannedEvents} planned`,
      min: 0,
      max: 1,
      fmt: (v) => pct(v),
      diffFmt: formatPts,
      higherBetter: true,
    },
    {
      label: "Stores confirmed",
      get: (c) => c.metrics.confirmationRate,
      detail: (c) => `${c.metrics.confirmedEver} of ${c.metrics.requestedEver} asked`,
      min: 0,
      max: 1,
      fmt: (v) => pct(v),
      diffFmt: formatPts,
      higherBetter: true,
    },
    {
      label: "Budget used",
      get: (c) => c.metrics.budgetUtilization,
      detail: (c) => `${money(c.metrics.cost)} of ${money(c.cost_budget)}`,
      min: 0,
      max: maxBudget,
      fmt: (v) => pct(v),
      diffFmt: formatPts,
      higherBetter: false,
      ref: { value: 1, label: "100% budget cap" },
    },
    {
      label: "Margin to date",
      get: (c) => (c.metrics.cost > 0 ? c.metrics.profitMargin : null),
      detail: (c) => `${money(c.metrics.profit)} on ${money(c.client_pays)}`,
      min: marginMin,
      max: marginMax,
      fmt: (v) => pct(v),
      diffFmt: formatPts,
      higherBetter: true,
      ref: marginMin < 0 ? { value: 0, label: "0% breakeven" } : undefined,
    },
    {
      label: "Cost / interaction",
      get: (c) => c.metrics.costPerInteraction,
      detail: (c) => `${num(c.metrics.results.interactions)} interactions`,
      min: 0,
      max: unitMax((c) => c.metrics.costPerInteraction, 5),
      fmt: (v) => unitMoney(v),
      diffFmt: (d) => unitMoney(d),
      higherBetter: false,
    },
    {
      label: "Cost / sample",
      get: (c) => c.metrics.costPerSample,
      detail: (c) => `${num(c.metrics.results.samples)} samples`,
      min: 0,
      max: unitMax((c) => c.metrics.costPerSample, 5),
      fmt: (v) => unitMoney(v),
      diffFmt: (d) => unitMoney(d),
      higherBetter: false,
    },
    {
      label: "Cost / lead",
      get: (c) => c.metrics.costPerLead,
      detail: (c) => `${num(c.metrics.results.leads)} leads`,
      min: 0,
      max: unitMax((c) => c.metrics.costPerLead, 50),
      fmt: (v) => unitMoney(v),
      diffFmt: (d) => unitMoney(d),
      higherBetter: false,
    },
  ];

  return (
    <section className="cmp-panel" aria-label="Rates and unit economics">
      <div className="cmp-panel-head">
        <div className="cmp-panel-title">
          <h2>Rates &amp; unit economics</h2>
          <span className="small muted">
            {isPair
              ? "Hover any dot to see the company, campaign, and exact value"
              : "Hover a dot or client chip to trace one campaign across every metric"}
          </span>
        </div>
        <div className="cmp-legend">
          {campaigns.map((c, idx) => (
            <button
              key={c.id}
              type="button"
              className="cmp-legend-btn"
              data-highlighted={highlightedId === c.id || undefined}
              data-dimmed={highlightedId != null && highlightedId !== c.id ? true : undefined}
              onMouseEnter={() => onHighlight(c.id)}
              onMouseLeave={() => onHighlight(null)}
              onFocus={() => onHighlight(c.id)}
              onBlur={() => onHighlight(null)}
            >
              <span className="cmp-swatch" data-shape="dot" style={{ background: slotColor(idx) }} aria-hidden="true" />
              <span>{c.client_name}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="cmp-dumbbells">
        {metrics.map((m) => {
          const span = m.max - m.min || 1;
          const pos = (v: number) => clamp(((v - m.min) / span) * 100, 3, 97);
          const refPos = m.ref ? pos(m.ref.value) : null;

          const points = campaigns
            .map((c, idx) => {
              const value = m.get(c);
              return value == null ? null : { campaign: c, idx, value, pos: pos(value) };
            })
            .filter((p): p is NonNullable<typeof p> => p != null);

          const minPt = points.length > 0 ? points.reduce((best, p) => (p.value < best.value ? p : best)) : null;
          const maxPt = points.length > 0 ? points.reduce((best, p) => (p.value > best.value ? p : best)) : null;
          const spread = minPt && maxPt ? maxPt.value - minPt.value : null;
          const allTied = spread != null && Math.abs(spread) < EPS;
          const leader =
            points.length >= 2 && !allTied
              ? points.reduce((best, p) => (m.higherBetter ? (p.value > best.value ? p : best) : p.value < best.value ? p : best))
              : null;

          const valSummary = isPair
            ? `${points.find((p) => p.idx === 0) ? m.fmt(points.find((p) => p.idx === 0)!.value) : DASH} vs ${points.find((p) => p.idx === 1) ? m.fmt(points.find((p) => p.idx === 1)!.value) : DASH}`
            : points.length === 0
              ? DASH
              : allTied
                ? m.fmt(minPt!.value)
                : `${m.fmt(minPt!.value)} – ${m.fmt(maxPt!.value)}`;

          return (
            <div key={m.label} className={isPair ? "cmp-dumbbell-row" : "cmp-dumbbell-row cmp-dumbbell-row-multi"}>
              <div className="cmp-dumbbell-label">
                <span className="cmp-dumbbell-name">{m.label}</span>
                <span className="cmp-dumbbell-vals">{valSummary}</span>
              </div>

              <div className="cmp-dumbbell-track">
                <div className="cmp-dumbbell-rail" aria-hidden="true" />
                {refPos != null && m.ref && (
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <button
                          type="button"
                          className="cmp-dumbbell-ref"
                          style={{ left: `${refPos}%` }}
                          aria-label={m.ref.label}
                        />
                      }
                    />
                    <TooltipContent side="top" className="cmp-tooltip">
                      <div className="cmp-tooltip-head">{m.ref.label}</div>
                    </TooltipContent>
                  </Tooltip>
                )}

                {isPair && minPt && maxPt && !allTied && leader && (
                  <div
                    className="cmp-dumbbell-span"
                    style={{
                      left: `${Math.min(minPt.pos, maxPt.pos)}%`,
                      width: `${Math.abs(maxPt.pos - minPt.pos)}%`,
                      background: slotColor(leader.idx),
                    }}
                    aria-hidden="true"
                  />
                )}

                {points.map((pt) => {
                  const isHighlighted = highlightedId === pt.campaign.id;
                  const isDimmed = highlightedId != null && !isHighlighted;
                  return (
                    <Tooltip key={pt.campaign.id}>
                      <TooltipTrigger
                        render={
                          <button
                            type="button"
                            className="cmp-dumbbell-dot"
                            data-highlighted={isHighlighted || undefined}
                            data-dimmed={isDimmed || undefined}
                            style={{ left: `${pt.pos}%`, background: slotColor(pt.idx) }}
                            aria-label={`${pt.campaign.client_name} (${pt.campaign.name}) ${m.label}: ${m.fmt(pt.value)}`}
                            onMouseEnter={() => onHighlight(pt.campaign.id)}
                            onMouseLeave={() => onHighlight(null)}
                            onFocus={() => onHighlight(pt.campaign.id)}
                            onBlur={() => onHighlight(null)}
                          />
                        }
                      />
                      <TooltipContent side="top" className="cmp-tooltip">
                        <div className="cmp-tooltip-head">
                          <span className="cmp-swatch" data-shape="dot" style={{ background: slotColor(pt.idx) }} aria-hidden="true" />
                          <span>{pt.campaign.client_name}</span>
                        </div>
                        <div className="cmp-tooltip-val">
                          {m.label}: {m.fmt(pt.value)}
                        </div>
                        <div className="cmp-tooltip-sub">
                          {pt.campaign.name} · {m.detail(pt.campaign)}
                        </div>
                      </TooltipContent>
                    </Tooltip>
                  );
                })}
              </div>

              <div className="cmp-dumbbell-delta">
                {points.length < 2 ? (
                  <span className="muted">{DASH}</span>
                ) : allTied ? (
                  <span className="muted">Tied</span>
                ) : isPair && leader ? (
                  <span className="cmp-delta-tag">
                    <span className="cmp-swatch" data-shape="dot" style={{ background: slotColor(leader.idx) }} aria-hidden="true" />
                    <span>Δ {m.diffFmt(spread!)}</span>
                  </span>
                ) : leader ? (
                  <span className="cmp-delta-tag" title={`Best: ${leader.campaign.name} (${m.fmt(leader.value)})`}>
                    <span className="cmp-swatch" data-shape="dot" style={{ background: slotColor(leader.idx) }} aria-hidden="true" />
                    <span>{m.fmt(leader.value)}</span>
                  </span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
