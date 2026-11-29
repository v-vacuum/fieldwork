import { Link } from "react-router";
import type { CampaignSummary } from "../../../shared/api.ts";
import { CAMPAIGN_STATUS_LABEL } from "../../../shared/domain.ts";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../components/ui/tooltip.tsx";
import { Button } from "../../ui/controls.tsx";
import { CampaignStatusBadge } from "../../ui/data.tsx";
import { BaselinePinIcon, CloseIcon, PlusIcon, SwapIcon } from "../../ui/icons.tsx";
import { Combobox, ComboboxButton, type Option } from "../../ui/Select.tsx";
import { CAMPAIGN_TONE } from "../../ui/tones.ts";
import { dateSpan } from "../campaign/dates.ts";
import { byStatus } from "../campaign/order.ts";
import { MAX_COMPARE, slotColor } from "./palette.ts";

function campaignOptions(campaigns: CampaignSummary[]): Option<number>[] {
  return [...campaigns].sort(byStatus).map((c) => ({
    value: c.id,
    label: c.name,
    detail: `${c.client_name} · ${CAMPAIGN_STATUS_LABEL[c.status]}`,
    tone: CAMPAIGN_TONE[c.status],
  }));
}

export function ComparePicker({
  campaigns,
  selected,
  baselineId,
  highlightedId,
  onSelectPair,
  onSwap,
  onAdd,
  onRemove,
  onSetBaseline,
  onHighlight,
}: {
  campaigns: CampaignSummary[];
  selected: CampaignSummary[];
  baselineId: number | null;
  highlightedId: number | null;
  onSelectPair: (slot: "a" | "b", id: number) => void;
  onSwap: () => void;
  onAdd: (id: number) => void;
  onRemove: (id: number) => void;
  onSetBaseline: (id: number) => void;
  onHighlight: (id: number | null) => void;
}) {
  const selectedIds = new Set(selected.map((c) => c.id));
  const addable = campaignOptions(campaigns.filter((c) => !selectedIds.has(c.id)));
  const atLimit = selected.length >= MAX_COMPARE;

  if (selected.length >= 3) {
    return (
      <div className="cmp-chips-bar" role="region" aria-label="Compared campaigns">
        <div className="cmp-chips-list">
          {selected.map((c, idx) => {
            const isBaseline = c.id === baselineId;
            const isDimmed = highlightedId != null && highlightedId !== c.id;
            return (
              <div
                key={c.id}
                className="cmp-chip"
                data-baseline={isBaseline || undefined}
                data-highlighted={highlightedId === c.id || undefined}
                data-dimmed={isDimmed || undefined}
                onMouseEnter={() => onHighlight(c.id)}
                onMouseLeave={() => onHighlight(null)}
              >
                <span className="cmp-swatch" data-shape="dot" style={{ background: slotColor(idx) }} aria-hidden="true" />
                <div className="cmp-chip-text">
                  <Link to={`/campaigns/${c.id}`} className="cmp-chip-name">
                    {c.name}
                  </Link>
                  <span className="cmp-chip-client">{c.client_name}</span>
                </div>
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <button
                        type="button"
                        className="cmp-chip-btn"
                        data-active={isBaseline || undefined}
                        aria-pressed={isBaseline}
                        aria-label={isBaseline ? `${c.name} is the baseline campaign` : `Set ${c.name} as baseline`}
                        onClick={() => onSetBaseline(c.id)}
                      >
                        <BaselinePinIcon aria-hidden="true" />
                        {isBaseline && <span>Baseline</span>}
                      </button>
                    }
                  />
                  <TooltipContent side="bottom">
                    {isBaseline ? "Pinned as baseline for table deltas" : "Pin as baseline for table deltas"}
                  </TooltipContent>
                </Tooltip>
                <button
                  type="button"
                  className="cmp-chip-remove"
                  aria-label={`Remove ${c.name}`}
                  onClick={() => {
                    onHighlight(null);
                    onRemove(c.id);
                  }}
                >
                  <CloseIcon aria-hidden="true" />
                </button>
              </div>
            );
          })}

          {addable.length > 0 && !atLimit ? (
            <ComboboxButton
              trigger={
                <Button variant="secondary" className="cmp-add-btn">
                  <PlusIcon aria-hidden="true" />
                  Add campaign
                </Button>
              }
              options={addable}
              value={null}
              onChange={onAdd}
              searchLabel="Add campaign to comparison"
            />
          ) : (
            atLimit && (
              <span className="small muted cmp-limit-note">
                Max {MAX_COMPARE} campaigns
              </span>
            )
          )}
        </div>
      </div>
    );
  }

  const options = campaignOptions(campaigns);
  const a = selected[0] ?? null;
  const b = selected[1] ?? null;

  return (
    <div className="cmp-picker" role="region" aria-label="Choose campaigns to compare">
      <div
        className="cmp-picker-slot"
        onMouseEnter={() => a && onHighlight(a.id)}
        onMouseLeave={() => onHighlight(null)}
      >
        <div className="cmp-picker-field">
          <div className="cmp-picker-label">
            <span className="cmp-swatch" style={{ background: slotColor(0) }} aria-hidden="true" />
            <span>Campaign A</span>
            {a && (
              <Link to={`/campaigns/${a.id}`} className="cmp-picker-link">
                Open campaign
              </Link>
            )}
          </div>
          <Combobox
            options={options}
            value={a?.id ?? null}
            onChange={(id) => onSelectPair("a", id)}
            placeholder="Pick first campaign…"
            searchLabel="Search Campaign A"
            aria-label="Campaign A"
          />
        </div>
        {a && (
          <div className="cmp-picker-meta">
            <CampaignStatusBadge status={a.status} />
            <span>{dateSpan(a.start_date, a.end_date)}</span>
          </div>
        )}
      </div>

      <Button
        variant="secondary"
        className="cmp-picker-swap"
        disabled={!a || !b}
        onClick={onSwap}
        aria-label="Swap Campaign A and Campaign B"
      >
        <SwapIcon aria-hidden="true" />
        Swap
      </Button>

      <div
        className="cmp-picker-slot"
        onMouseEnter={() => b && onHighlight(b.id)}
        onMouseLeave={() => onHighlight(null)}
      >
        <div className="cmp-picker-field">
          <div className="cmp-picker-label">
            <span className="cmp-swatch" style={{ background: slotColor(1) }} aria-hidden="true" />
            <span>Campaign B</span>
            {b && (
              <Link to={`/campaigns/${b.id}`} className="cmp-picker-link">
                Open campaign
              </Link>
            )}
          </div>
          <Combobox
            options={options}
            value={b?.id ?? null}
            onChange={(id) => onSelectPair("b", id)}
            placeholder="Pick second campaign…"
            searchLabel="Search Campaign B"
            aria-label="Campaign B"
          />
        </div>
        {b && (
          <div className="cmp-picker-meta">
            <CampaignStatusBadge status={b.status} />
            <span>{dateSpan(b.start_date, b.end_date)}</span>
          </div>
        )}
      </div>

      {selected.length === 2 && addable.length > 0 && (
        <div className="cmp-picker-add">
          <ComboboxButton
            trigger={
              <Button variant="ghost" className="cmp-add-btn">
                <PlusIcon aria-hidden="true" />
                Add
              </Button>
            }
            options={addable}
            value={null}
            onChange={onAdd}
            searchLabel="Add another campaign"
            align="end"
          />
        </div>
      )}
    </div>
  );
}
