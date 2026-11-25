import { type ReactNode, useState } from "react";
import { Link, type LinkProps } from "react-router";
import {
  ATTENTION_LABEL,
  type AttentionKind,
  CAMPAIGN_STATUS_LABEL,
  type CampaignStatus,
  EVENT_DISPLAY_STATUS_LABEL,
  type EventDisplayStatus,
  type EventStatusSource,
  eventDisplayStatus,
} from "../../shared/domain.ts";
import { ATTENTION_TONE, CAMPAIGN_TONE, EVENT_TONE, type Tone } from "./tones.ts";

export type Column<T> = {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** A quieter second line in the same cell. */
  secondary?: (row: T) => ReactNode;
  numeric?: boolean;
  footer?: ReactNode;
  /** The cell that names the row. Its content becomes the row's link or button. */
  primary?: boolean;
};

type RowKey = string | number;

export type Selection<K extends RowKey = number> = {
  selected: ReadonlySet<K>;
  toggle: (key: K) => void;
  /** Selects all of these, or clears them when every one is already selected. */
  toggleAll: (keys: readonly K[]) => void;
  clear: () => void;
};

export function useSelection<K extends RowKey = number>(): Selection<K> {
  const [selected, setSelected] = useState<ReadonlySet<K>>(new Set());
  return {
    selected,
    toggle: (key) =>
      setSelected((s) => {
        const next = new Set(s);
        if (!next.delete(key)) next.add(key);
        return next;
      }),
    toggleAll: (keys) =>
      setSelected((s) => {
        const next = new Set(s);
        if (keys.every((k) => s.has(k))) for (const k of keys) next.delete(k);
        else for (const k of keys) next.add(k);
        return next;
      }),
    clear: () => setSelected(new Set()),
  };
}

/** Where a row goes: a link when it has an address, otherwise an action. */
type RowTarget<T> =
  | { rowHref: (row: T) => LinkProps["to"]; onRowClick?: never }
  | { rowHref?: never; onRowClick: (row: T) => void }
  | { rowHref?: never; onRowClick?: never };

/**
 * With `rowHref` or `onRowClick` and a `primary` column, the whole row is the target: the primary
 * cell holds a real link or button stretched over the row, so keyboard, right-click and
 * open-in-new-tab all work. Other links and controls in the row stay separately clickable.
 */
export function Table<T, K extends RowKey = number>({
  columns,
  rows,
  rowKey,
  rowHref,
  onRowClick,
  selection,
  rowLabel,
  empty = "Nothing here yet.",
  caption,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => K;
  /** Adds a checkbox column. */
  selection?: Selection<K>;
  /** Names each row's checkbox. */
  rowLabel?: (row: T) => string;
  empty?: ReactNode;
  caption?: string;
} & RowTarget<T>) {
  if (rows.length === 0) return <Empty>{empty}</Empty>;
  const hasFooter = columns.some((c) => c.footer !== undefined);
  const hasPrimary = columns.some((c) => c.primary);
  const clickable = Boolean(rowHref ?? onRowClick);
  const cellContent = (c: Column<T>, row: T) => {
    const content =
      c.primary && rowHref ? (
        <Link className="row-link" to={rowHref(row)}>
          {c.cell(row)}
        </Link>
      ) : c.primary && onRowClick ? (
        <button type="button" className="row-link" onClick={() => onRowClick(row)}>
          {c.cell(row)}
        </button>
      ) : (
        c.cell(row)
      );
    const second = c.secondary?.(row);
    if (second == null || second === "") return content;
    return (
      <div className="stack-tight">
        <span>{content}</span>
        <span className="small muted">{second}</span>
      </div>
    );
  };
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label={caption ?? "Table"}>
      <table className="table">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr>
            {selection && (
              <th scope="col" className="check-cell">
                <SelectAll selection={selection} keys={rows.map(rowKey)} />
              </th>
            )}
            {columns.map((c) => (
              <th key={c.key} scope="col" className={c.numeric ? "num" : undefined}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={rowKey(row)}
              data-clickable={clickable ? "true" : undefined}
              data-selected={selection?.selected.has(rowKey(row)) || undefined}
              onClick={
                onRowClick && !hasPrimary
                  ? (e) => {
                      if ((e.target as HTMLElement).closest("a, button, input, select, label")) return;
                      onRowClick(row);
                    }
                  : undefined
              }
            >
              {selection && (
                <td className="check-cell">
                  <label className="check-hit">
                    <input
                      type="checkbox"
                      aria-label={`Select ${rowLabel?.(row) ?? `row ${i + 1}`}`}
                      checked={selection.selected.has(rowKey(row))}
                      onChange={() => selection.toggle(rowKey(row))}
                    />
                  </label>
                </td>
              )}
              {columns.map((c) => (
                <td key={c.key} className={c.numeric ? "num" : undefined}>
                  {cellContent(c, row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {hasFooter && (
          <tfoot>
            <tr>
              {selection && <td />}
              {columns.map((c) => (
                <td key={c.key} className={c.numeric ? "num" : undefined}>
                  {c.footer}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}

function SelectAll<K extends RowKey>({ selection, keys }: { selection: Selection<K>; keys: K[] }) {
  const count = keys.filter((k) => selection.selected.has(k)).length;
  return (
    <label className="check-hit">
      <input
        type="checkbox"
        aria-label="Select all"
        checked={count === keys.length}
        ref={(el) => {
          if (el) el.indeterminate = count > 0 && count < keys.length;
        }}
        onChange={() => selection.toggleAll(keys)}
      />
    </label>
  );
}

export function Stats({ children }: { children: ReactNode }) {
  return <dl className="stats">{children}</dl>;
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="stat">
      <dt className="stat-label">{label}</dt>
      <dd className="stat-value">
        {value}
      </dd>
      {hint && <dd className="small muted">{hint}</dd>}
    </div>
  );
}

/** Pills. The tones from tones.ts colour a status; "default", "strong" and "faint" are monochrome emphasis. */
export function Badge({ tone = "default", children }: { tone?: Tone | "default" | "strong" | "faint"; children: ReactNode }) {
  return (
    <span className="badge" data-tone={tone}>
      {children}
    </span>
  );
}

type EventStatusProps = { event: EventStatusSource; status?: never } | { event?: never; status: EventDisplayStatus };

/** Pass the event so an old unanswered request shows as "No response". A bare status suits legends and filters. */
export function EventStatusBadge({ event, status }: EventStatusProps) {
  const shown = event ? eventDisplayStatus(event) : status;
  return <Badge tone={EVENT_TONE[shown]}>{EVENT_DISPLAY_STATUS_LABEL[shown]}</Badge>;
}

export const CampaignStatusBadge = ({ status }: { status: CampaignStatus }) => (
  <Badge tone={CAMPAIGN_TONE[status]}>{CAMPAIGN_STATUS_LABEL[status]}</Badge>
);

export const AttentionBadge = ({ kind }: { kind: AttentionKind }) => <Badge tone={ATTENTION_TONE[kind]}>{ATTENTION_LABEL[kind]}</Badge>;

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

/** A horizontal meter for a 0–1 share; values above 1 fill the bar. A tone recolours the fill, for shares that have gone wrong. */
export function Meter({ value, label, tone }: { value: number | null; label: string; tone?: Tone }) {
  const clamped = Math.max(0, Math.min(1, value ?? 0));
  return (
    <div
      className="bar"
      data-tone={tone}
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(clamped * 100)}
      aria-valuetext={`${Math.round((value ?? 0) * 100)}%`}
    >
      <span style={{ width: `${clamped * 100}%` }} />
    </div>
  );
}

export function Loading() {
  return <p className="muted" aria-live="polite">Loading…</p>;
}

export function LoadError({ error }: { error: unknown }) {
  return (
    <p role="alert">
      {error instanceof Error ? error.message : "Couldn't load this page."}
    </p>
  );
}
