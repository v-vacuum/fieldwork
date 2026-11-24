import { useState } from "react";
import { Link } from "react-router";
import type { AttentionEntry } from "../../../shared/api.ts";
import { ATTENTION_LABEL, type AttentionKind } from "../../../shared/domain.ts";
import { day } from "../../format.ts";
import { Badge } from "../../ui/data.tsx";
import { daysBetween, relativeDay } from "./dates.ts";
import { ChevronIcon } from "./icons.tsx";

/** Breaks ties between kinds whose most urgent item falls on the same day. */
const KIND_ORDER: readonly AttentionKind[] = [
  "declined",
  "no_response",
  "no_staff",
  "double_booked",
  "needs_results",
  "campaign_overspend",
  "over_budget",
];

const KIND_ACTION: Record<AttentionKind, string> = {
  declined: "Rebook",
  no_response: "Follow up",
  no_staff: "Assign staff",
  double_booked: "Fix overlap",
  needs_results: "Enter results",
  campaign_overspend: "Review budget",
  over_budget: "Review costs",
};

/** Up to this many rows every item is listed. Past it, groups shorten and can be picked one at a time. */
const LIST_ALL_UP_TO = 10;
const GROUP_PREVIEW = 3;
const SOON_DAYS = 3;

type Group = { kind: AttentionKind; items: AttentionEntry[]; total: number };

const urgency = (today: string, date: string | null) => {
  if (!date) return Number.POSITIVE_INFINITY;
  const days = daysBetween(today, date);
  // Past dates can no longer be saved, so they come after everything still ahead.
  return days >= 0 ? days : Number.MAX_SAFE_INTEGER;
};

export const attentionCount = (items: AttentionEntry[]) => items.reduce((sum, i) => sum + i.count, 0);

function groupByKind(items: AttentionEntry[], today: string): Group[] {
  const soonest = (g: Group) => urgency(today, g.items[0].date);
  return KIND_ORDER.map((kind) => {
    const list = items
      .filter((i) => i.kind === kind)
      .sort((a, b) => urgency(today, a.date) - urgency(today, b.date) || (a.date ?? "").localeCompare(b.date ?? ""));
    return { kind, items: list, total: attentionCount(list) };
  })
    .filter((g) => g.items.length > 0)
    .sort((a, b) => (soonest(a) === soonest(b) ? 0 : soonest(a) - soonest(b)));
}


export function AttentionList({ items, today }: { items: AttentionEntry[]; today: string }) {
  const [picked, setPicked] = useState<AttentionKind | null>(null);
  if (items.length === 0) return <p className="tile-empty">Nothing needs attention.</p>;

  const groups = groupByKind(items, today);
  const long = items.length > LIST_ALL_UP_TO;
  // The picked kind can be cleared elsewhere while it is selected.
  const only = long ? groups.find((g) => g.kind === picked) : undefined;
  return (
    <>
      {long && (
        <div className="attention-filter" role="group" aria-label="Show">
          <button type="button" className="chip" aria-pressed={!only} onClick={() => setPicked(null)}>
            All <span className="chip-count">{attentionCount(items)}</span>
          </button>
          {groups.map((g) => (
            <button key={g.kind} type="button" className="chip" aria-pressed={only?.kind === g.kind} onClick={() => setPicked(g.kind)}>
              {KIND_ACTION[g.kind]} <span className="chip-count">{g.total}</span>
            </button>
          ))}
        </div>
      )}
      {(only ? [only] : groups).map((g) => {
        const shown = long && !only ? g.items.slice(0, GROUP_PREVIEW) : g.items;
        const hidden = g.items.length - shown.length;
        return (
          <section key={g.kind} className="attention-group" aria-label={`${ATTENTION_LABEL[g.kind]}, ${g.total}`}>
            <div className="attention-kind">
              <KindBadge kind={g.kind} />
              <span className="tile-count">{g.total}</span>
            </div>
            <ul className="rows">
              {shown.map((item) => (
                <li key={`${item.href}-${item.subject}`}>
                  <AttentionRow item={item} today={today} />
                </li>
              ))}
              {hidden > 0 && (
                <li>
                  <button type="button" className="rows-more" onClick={() => setPicked(g.kind)}>
                    {hidden} more to {KIND_ACTION[g.kind].toLowerCase()}
                  </button>
                </li>
              )}
            </ul>
          </section>
        );
      })}
    </>
  );
}

function AttentionRow({ item, today }: { item: AttentionEntry; today: string }) {
  // Events open in the side panel over this page, so closing it returns to the list.
  const to = item.event_id == null ? item.href : { search: `?event=${item.event_id}` };
  const soon = item.date != null && urgency(today, item.date) <= SOON_DAYS;
  return (
    <Link to={to} className="row-link attention-row">
      <span className="row-main">
        <span className="row-title">{item.subject}</span>
        <span className="row-sub">{[item.note, item.context].filter(Boolean).join(" · ")}</span>
      </span>
      {item.date && (
        <span className="row-when" data-soon={soon}>
          <span className="row-title">{relativeDay(today, item.date)}</span>
          <span className="row-sub">{day(item.date)}</span>
        </span>
      )}
      <span className="row-action">
        {KIND_ACTION[item.kind]}
        <ChevronIcon />
      </span>
    </Link>
  );
}

function KindBadge({ kind }: { kind: AttentionKind }) {
  return <Badge tone={kind === "declined" || kind === "campaign_overspend" ? "strong" : "default"}>{ATTENTION_LABEL[kind]}</Badge>;
}
