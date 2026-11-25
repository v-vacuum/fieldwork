import type { EventSummary } from "../../../shared/api.ts";
import type { Filters } from "../../ui/filters.ts";
import { campaignTone } from "./model.ts";

const CAMPAIGN_FILTER = "campaign";

/**
 * The campaigns on screen and their colours. Each one is a switch on the campaign filter, so
 * hiding one here and filtering in the bar are the same thing.
 */
export function Legend({ filters, events }: { filters: Filters<EventSummary>; events: readonly EventSummary[] }) {
  const def = filters.defs.find((d) => d.key === CAMPAIGN_FILTER);
  if (def?.kind !== "multi") return null;
  const names = new Map(events.map((e) => [e.campaign_id, e.campaign_name]));
  const campaigns = [...names].sort(([, a], [, b]) => a.localeCompare(b));
  const all = def.options.map((o) => String(o.value));
  const set = filters.values[CAMPAIGN_FILTER];
  const shown = set?.kind === "multi" ? set.values : all;

  // An empty filter means every campaign, so hiding the last one brings them all back.
  const toggle = (id: string) => {
    const next = shown.includes(id) ? shown.filter((v) => v !== id) : [...shown, id];
    const everything = next.length === 0 || all.every((v) => next.includes(v));
    filters.set(CAMPAIGN_FILTER, everything ? null : { kind: "multi", values: next });
  };

  return (
    <div className="cal-legend" role="group" aria-label="Campaigns">
      {campaigns.map(([id, name]) => (
        <button
          key={id}
          type="button"
          className="cal-legend-item"
          title={name}
          data-tone={campaignTone(id)}
          aria-pressed={shown.includes(String(id))}
          onClick={() => toggle(String(id))}
        >
          <span className="cal-swatch" aria-hidden="true" />
          <span className="cal-truncate">{name}</span>
        </button>
      ))}
    </div>
  );
}
