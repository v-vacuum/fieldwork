import type { CSSProperties } from "react";
import type { ClientMargin } from "../../../shared/api.ts";
import { money } from "../../format.ts";
import { Margin } from "./Figures.tsx";

/** Losses past this share are drawn at full length, so one bad client doesn't flatten the rest. */
const MOST_NEGATIVE = -1;

export function ClientMargins({ data }: { data: ClientMargin[] }) {
  if (data.length === 0) return <p className="tile-empty">Margins appear once a campaign is active.</p>;
  const drawn = (margin: number | null) => Math.max(MOST_NEGATIVE, Math.min(1, margin ?? 0));
  const low = Math.min(0, ...data.map((d) => drawn(d.margin)));
  const span = 1 - low;
  return (
    <ul className="margins" style={{ "--zero": `${(-low / span) * 100}%` } as CSSProperties}>
      {data.map((d) => {
        const value = drawn(d.margin);
        return (
          <li key={d.client_id} className="margin-row">
            <span className="row-main">
              <span className="row-title">{d.client_name}</span>
              <span className="row-sub">
                {money(d.client_pays - d.cost)} of {money(d.client_pays)}
              </span>
            </span>
            <span className="margin-track" aria-hidden="true">
              {d.margin != null && (
                <span
                  className="margin-bar"
                  data-problem={value < 0}
                  style={{
                    insetInlineStart: `${((Math.min(0, value) - low) / span) * 100}%`,
                    inlineSize: `${(Math.abs(value) / span) * 100}%`,
                  }}
                />
              )}
            </span>
            <span className="margin-value">
              <Margin value={d.margin} />
            </span>
          </li>
        );
      })}
    </ul>
  );
}
