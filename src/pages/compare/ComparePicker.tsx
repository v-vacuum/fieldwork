import { Link } from "react-router";
import type { CampaignSummary } from "../../../shared/api.ts";
import { CAMPAIGN_STATUS_LABEL } from "../../../shared/domain.ts";
import { Button } from "../../ui/controls.tsx";
import { CampaignStatusBadge } from "../../ui/data.tsx";
import { SwapIcon } from "../../ui/icons.tsx";
import { Combobox, type Option } from "../../ui/Select.tsx";
import { CAMPAIGN_TONE } from "../../ui/tones.ts";
import { dateSpan } from "../campaign/dates.ts";
import { byStatus } from "../campaign/order.ts";

export function ComparePicker({
  campaigns,
  a,
  b,
  onSelect,
  onSwap,
}: {
  campaigns: CampaignSummary[];
  a: CampaignSummary | null;
  b: CampaignSummary | null;
  onSelect: (slot: "a" | "b", id: number) => void;
  onSwap: () => void;
}) {
  const options: Option<number>[] = [...campaigns].sort(byStatus).map((c) => ({
    value: c.id,
    label: c.name,
    detail: `${c.client_name} · ${CAMPAIGN_STATUS_LABEL[c.status]}`,
    tone: CAMPAIGN_TONE[c.status],
  }));

  return (
    <div className="cmp-picker" role="region" aria-label="Choose campaigns to compare">
      <div className="cmp-picker-slot">
        <div className="cmp-picker-field">
          <div className="cmp-picker-label">
            <span className="cmp-swatch" data-side="a" aria-hidden="true" />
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
            onChange={(id) => onSelect("a", id)}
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

      <div className="cmp-picker-slot">
        <div className="cmp-picker-field">
          <div className="cmp-picker-label">
            <span className="cmp-swatch" data-side="b" aria-hidden="true" />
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
            onChange={(id) => onSelect("b", id)}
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
    </div>
  );
}
