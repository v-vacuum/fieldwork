import { useState } from "react";
import type { CampaignSummary } from "../../../shared/api.ts";
import { COST_CATEGORIES, COST_CATEGORY_LABEL, type CostCategory } from "../../../shared/domain.ts";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/tooltip.tsx";
import { money, pct } from "../../format.ts";
import { InfoIcon } from "../../ui/icons.tsx";
import { SegmentedControl } from "../../ui/SegmentedControl.tsx";
import { Select } from "../../ui/Select.tsx";
import { clamp, slotColor } from "./palette.ts";

const CAT_COLOR: Record<CostCategory, string> = {
  labour: "var(--cmp-cat-labour)",
  travel: "var(--cmp-cat-travel)",
  materials: "var(--cmp-cat-materials)",
  vendor: "var(--cmp-cat-vendor)",
  other: "var(--cmp-cat-other)",
};

type SortKey = "order" | "spend" | "budget" | "margin";

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "order", label: "Selected order" },
  { value: "spend", label: "Highest spend" },
  { value: "budget", label: "Highest budget %" },
  { value: "margin", label: "Highest margin" },
];

export function CostMixTab({
  campaigns,
  highlightedId,
  onHighlight,
}: {
  campaigns: CampaignSummary[];
  highlightedId: number | null;
  onHighlight: (id: number | null) => void;
}) {
  const [mode, setMode] = useState<"pct" | "abs">("pct");
  const [sortBy, setSortBy] = useState<SortKey>("order");

  const indexed = campaigns.map((c, idx) => ({ campaign: c, idx }));
  const ordered = [...indexed].sort((x, y) => {
    if (sortBy === "spend") return y.campaign.metrics.cost - x.campaign.metrics.cost;
    if (sortBy === "budget") return (y.campaign.metrics.budgetUtilization ?? -1) - (x.campaign.metrics.budgetUtilization ?? -1);
    if (sortBy === "margin") return (y.campaign.metrics.profitMargin ?? -Infinity) - (x.campaign.metrics.profitMargin ?? -Infinity);
    return x.idx - y.idx;
  });

  const maxCost = Math.max(...campaigns.map((c) => c.metrics.cost), 1);
  const maxPays = Math.max(...campaigns.map((c) => Math.max(c.client_pays, c.metrics.cost)), 1);

  return (
    <section className="cmp-panel" aria-label="Cost mix and margin">
      <div className="cmp-panel-head">
        <div className="cmp-panel-title">
          <h2>Cost mix &amp; margin</h2>
          <span className="small muted">Hover any bar segment to inspect exact category spend and margin figures</span>
        </div>
        <div className="cmp-panel-controls">
          {campaigns.length >= 3 && (
            <Select
              options={SORT_OPTIONS}
              value={sortBy}
              onChange={setSortBy}
              aria-label="Sort campaigns by"
              className="cmp-sort-select"
            />
          )}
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

        {ordered.map(({ campaign: c, idx }) => {
          const total = c.metrics.cost;
          const widthPct = mode === "abs" ? (total / maxCost) * 100 : 100;
          const isDimmed = highlightedId != null && highlightedId !== c.id;
          return (
            <div
              key={c.id}
              className="cmp-bar-block"
              data-dimmed={isDimmed || undefined}
              onMouseEnter={() => onHighlight(c.id)}
              onMouseLeave={() => onHighlight(null)}
            >
              <div className="cmp-bar-head">
                <span className="cmp-bar-name">
                  <span className="cmp-swatch" style={{ background: slotColor(idx) }} aria-hidden="true" />
                  <span>{c.name}</span>
                  <span className="small muted cmp-bar-client">{c.client_name}</span>
                </span>
                <span className="cmp-bar-meta">{money(total)} total</span>
              </div>
              {total <= 0 ? (
                <div className="cmp-stacked-empty">No spend recorded yet</div>
              ) : (
                <div className="cmp-stacked-track" role="group" aria-label={`${c.name} cost breakdown`}>
                  <div className="cmp-stacked-inner" style={{ width: `${widthPct}%` }}>
                    {COST_CATEGORIES.map((cat) => {
                      const val = c.metrics.breakdown[cat];
                      if (val <= 0) return null;
                      const share = (val / total) * 100;
                      const effectivePct = (share * widthPct) / 100;
                      const label = COST_CATEGORY_LABEL[cat];
                      return (
                        <Tooltip key={cat}>
                          <TooltipTrigger
                            render={
                              <button
                                type="button"
                                className="cmp-stacked-seg"
                                style={{ width: `${share}%`, background: CAT_COLOR[cat] }}
                                aria-label={`${c.name} ${label}: ${money(val)} (${Math.round(share)}%)`}
                              >
                                {effectivePct >= 2.5 ? `${Math.round(share)}%` : null}
                              </button>
                            }
                          />
                          <TooltipContent side="top" className="cmp-tooltip">
                            <div className="cmp-tooltip-head">
                              <span className="cmp-swatch" style={{ background: CAT_COLOR[cat] }} aria-hidden="true" />
                              <span>{label}</span>
                            </div>
                            <div className="cmp-tooltip-val">{money(val)}</div>
                            <div className="cmp-tooltip-sub">
                              {Math.round(share)}% of {money(total)} · {c.client_name}
                            </div>
                          </TooltipContent>
                        </Tooltip>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="cmp-mix-group cmp-mix-divider">
        <div className="cmp-bar-head">
          <div className="cmp-heading-with-tip">
            <span className="bold">Client pays → Cost vs. Budget cap → Profit</span>
            <Tooltip>
              <TooltipTrigger
                render={
                  <button type="button" className="cmp-info-trigger" aria-label="How to read the margin bar colors">
                    <InfoIcon aria-hidden="true" />
                  </button>
                }
              />
              <TooltipContent side="top" align="start" className="cmp-tooltip">
                <div className="cmp-tooltip-head">Bar color guide</div>
                <div className="cmp-tooltip-key">
                  <span className="cmp-swatch" style={{ background: "var(--tone-neutral-solid)" }} aria-hidden="true" />
                  <span>Gray — cost within budget</span>
                </div>
                <div className="cmp-tooltip-key">
                  <span className="cmp-swatch" style={{ background: "var(--cmp-warn)" }} aria-hidden="true" />
                  <span>Red — cost over the budget cap</span>
                </div>
                <div className="cmp-tooltip-key">
                  <span className="cmp-swatch" style={{ background: "var(--cmp-profit)" }} aria-hidden="true" />
                  <span>Green — remaining profit (client pays minus cost)</span>
                </div>
                <div className="cmp-tooltip-sub">Dashed line marks the cost budget cap.</div>
              </TooltipContent>
            </Tooltip>
          </div>
          <span className="muted">Dashed line = cost budget</span>
        </div>

        {ordered.map(({ campaign: c, idx }) => {
          const over = c.cost_budget > 0 && c.metrics.cost > c.cost_budget;
          const overBy = c.metrics.cost - c.cost_budget;
          const costW = clamp((c.metrics.cost / maxPays) * 100, 0, 100);
          const profitW = c.metrics.profit > 0 ? clamp((c.metrics.profit / maxPays) * 100, 0, 100 - costW) : 0;
          const capPos = c.cost_budget > 0 ? clamp((c.cost_budget / maxPays) * 100, 0, 100) : null;
          const isDimmed = highlightedId != null && highlightedId !== c.id;

          return (
            <div
              key={c.id}
              className="cmp-bar-block"
              data-dimmed={isDimmed || undefined}
              onMouseEnter={() => onHighlight(c.id)}
              onMouseLeave={() => onHighlight(null)}
            >
              <div className="cmp-bar-head">
                <span className="cmp-bar-name">
                  <span className="cmp-swatch" style={{ background: slotColor(idx) }} aria-hidden="true" />
                  <span>{c.name}</span>
                  <span className="small muted cmp-bar-client">{c.client_name}</span>
                </span>
                <span className="cmp-bar-meta" data-warn={over || c.metrics.profit < 0 || undefined}>
                  {money(c.metrics.cost)} cost · {money(c.metrics.profit)} margin{over ? " (over cap)" : ""}
                </span>
              </div>
              <div className="cmp-margin-track" role="group" aria-label={`${c.name} revenue, cost, and profit`}>
                {costW > 0 && (
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <button
                          type="button"
                          className="cmp-margin-cost"
                          data-warn={over || undefined}
                          style={{ width: `${costW}%` }}
                          aria-label={`${c.name} cost so far: ${money(c.metrics.cost)}`}
                        />
                      }
                    />
                    <TooltipContent side="top" className="cmp-tooltip">
                      <div className="cmp-tooltip-head">Cost so far</div>
                      <div className="cmp-tooltip-val">{money(c.metrics.cost)}</div>
                      <div className="cmp-tooltip-sub">
                        {over ? `${money(overBy)} over ${money(c.cost_budget)} budget` : `${pct(c.metrics.budgetUtilization)} of ${money(c.cost_budget)} budget`}
                      </div>
                    </TooltipContent>
                  </Tooltip>
                )}
                {profitW > 0 && (
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <button
                          type="button"
                          className="cmp-margin-profit"
                          style={{ width: `${profitW}%` }}
                          aria-label={`${c.name} profit to date: ${money(c.metrics.profit)}`}
                        />
                      }
                    />
                    <TooltipContent side="top" className="cmp-tooltip">
                      <div className="cmp-tooltip-head">Profit to date</div>
                      <div className="cmp-tooltip-val">{money(c.metrics.profit)}</div>
                      <div className="cmp-tooltip-sub">
                        {pct(c.metrics.profitMargin)} margin on {money(c.client_pays)} client fee
                      </div>
                    </TooltipContent>
                  </Tooltip>
                )}
                {capPos != null && (
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <button
                          type="button"
                          className="cmp-cap-line"
                          style={{ left: `${capPos}%` }}
                          aria-label={`${c.name} cost budget cap: ${money(c.cost_budget)}`}
                        />
                      }
                    />
                    <TooltipContent side="top" className="cmp-tooltip">
                      <div className="cmp-tooltip-head">Cost budget cap</div>
                      <div className="cmp-tooltip-val">{money(c.cost_budget)}</div>
                      <div className="cmp-tooltip-sub">{c.client_name}</div>
                    </TooltipContent>
                  </Tooltip>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
