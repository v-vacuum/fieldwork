import type { ReactNode } from "react";
import { CAMPAIGN_STATUS_LABEL, type CampaignStatus, EVENT_STATUS_LABEL, type EventStatus } from "../../shared/domain.ts";

export type Column<T> = {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  numeric?: boolean;
  footer?: ReactNode;
};

export function Table<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  empty = "Nothing here yet.",
  caption,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  onRowClick?: (row: T) => void;
  empty?: ReactNode;
  caption?: string;
}) {
  if (rows.length === 0) return <Empty>{empty}</Empty>;
  const hasFooter = columns.some((c) => c.footer !== undefined);
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label={caption ?? "Table"}>
      <table className="table">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" className={c.numeric ? "num" : undefined}>
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              data-clickable={onRowClick ? "true" : undefined}
              onClick={
                onRowClick
                  ? (e) => {
                      if ((e.target as HTMLElement).closest("a, button, input, select, label")) return;
                      onRowClick(row);
                    }
                  : undefined
              }
            >
              {columns.map((c) => (
                <td key={c.key} className={c.numeric ? "num" : undefined}>
                  {c.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {hasFooter && (
          <tfoot>
            <tr>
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

type Tone = "default" | "strong" | "faint";

export function Badge({ tone = "default", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className="badge" data-tone={tone}>
      {children}
    </span>
  );
}

const EVENT_TONE: Record<EventStatus, Tone> = {
  unscheduled: "faint",
  requested: "default",
  confirmed: "default",
  declined: "strong",
  needs_results: "strong",
  complete: "faint",
  cancelled: "faint",
};

export const EventStatusBadge = ({ status }: { status: EventStatus }) => (
  <Badge tone={EVENT_TONE[status]}>{EVENT_STATUS_LABEL[status]}</Badge>
);

export const CampaignStatusBadge = ({ status }: { status: CampaignStatus }) => (
  <Badge tone={status === "active" ? "default" : "faint"}>{CAMPAIGN_STATUS_LABEL[status]}</Badge>
);

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

/** A horizontal meter for a 0–1 share; values above 1 fill the bar. */
export function Meter({ value, label }: { value: number | null; label: string }) {
  const clamped = Math.max(0, Math.min(1, value ?? 0));
  return (
    <div className="bar" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((value ?? 0) * 100)}>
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
