import { type KeyboardEvent, useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import type { CampaignSummary, Client, CloseOutRow, EventSummary, Location } from "../../shared/api.ts";
import {
  EVENT_STATUSES,
  EVENT_STATUS_LABEL,
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABEL,
  type EventStatus,
  type ExpenseCategory,
  type PrimaryGoal,
} from "../../shared/domain.ts";
import { api, useAction, useApi } from "../api.ts";
import { EventTable, useOpenEvent } from "../components.tsx";
import { day } from "../format.ts";
import { Button, Field, Input, Select } from "../ui/controls.tsx";
import { Empty, LoadError, Loading } from "../ui/data.tsx";
import { PageHeader, Section } from "../ui/layout.tsx";

const FILTERS = ["status", "campaign", "client", "location", "from", "to"] as const;

export function EventsPage() {
  const [params, setParams] = useSearchParams();
  const campaigns = useApi<CampaignSummary[]>("/campaigns");
  const clients = useApi<Client[]>("/clients");
  const locations = useApi<Location[]>("/locations");
  const status = params.get("status") as EventStatus | null;
  const query = new URLSearchParams();
  for (const f of FILTERS) {
    const v = params.get(f);
    if (v) query.set(f, v);
  }

  const setFilter = (key: (typeof FILTERS)[number], value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  return (
    <>
      <PageHeader title={status === "needs_results" ? "Close out events" : "Events"} />
      <div className="row row-bottom">
        <Field label="Status">
          {(p) => (
            <Select {...p} value={status ?? ""} onChange={(e) => setFilter("status", e.target.value)}>
              <option value="">Any status</option>
              {EVENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {EVENT_STATUS_LABEL[s]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Client">
          {(p) => (
            <Select {...p} value={params.get("client") ?? ""} onChange={(e) => setFilter("client", e.target.value)}>
              <option value="">All clients</option>
              {clients.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Campaign">
          {(p) => (
            <Select {...p} value={params.get("campaign") ?? ""} onChange={(e) => setFilter("campaign", e.target.value)}>
              <option value="">All campaigns</option>
              {campaigns.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Location">
          {(p) => (
            <Select {...p} value={params.get("location") ?? ""} onChange={(e) => setFilter("location", e.target.value)}>
              <option value="">All locations</option>
              {locations.data?.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="From">{(p) => <Input {...p} type="date" value={params.get("from") ?? ""} onChange={(e) => setFilter("from", e.target.value)} />}</Field>
        <Field label="To">{(p) => <Input {...p} type="date" value={params.get("to") ?? ""} onChange={(e) => setFilter("to", e.target.value)} />}</Field>
        {query.size > 0 && (
          <Button variant="ghost" onClick={() => setParams(new URLSearchParams(), { replace: true })}>
            Clear filters
          </Button>
        )}
      </div>
      {status === "needs_results" ? (
        <CloseOutGrid campaign={params.get("campaign")} />
      ) : (
        <EventList query={query.toString()} />
      )}
    </>
  );
}

function EventList({ query }: { query: string }) {
  const q = useApi<EventSummary[]>(`/events${query ? `?${query}` : ""}`);
  if (q.isPending) return <Loading />;
  if (q.error) return <LoadError error={q.error} />;
  return (
    <>
      <p className="small muted">{q.data.length} events</p>
      <EventTable events={q.data} showCampaign />
    </>
  );
}

type RowDraft = {
  hours: Record<number, string>;
  expenses: Record<ExpenseCategory, string>;
  left: Record<number, string>;
  interactions: string;
  samples: string;
  leads: string;
  sales: string;
  notes: string;
};

const toDraft = (r: CloseOutRow): RowDraft => ({
  hours: Object.fromEntries(r.assignments.map((a) => [a.id, String(a.actual_hours ?? a.scheduled_hours)])),
  expenses: Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c, r.expenses[c] ? String(r.expenses[c]) : ""])) as Record<ExpenseCategory, string>,
  left: Object.fromEntries(r.items.map((i) => [i.item_id, i.quantity_left?.toString() ?? ""])),
  interactions: r.results?.interactions?.toString() ?? "",
  samples: r.results?.samples?.toString() ?? "",
  leads: r.results?.leads?.toString() ?? "",
  sales: r.results?.sales?.toString() ?? "",
  notes: r.notes,
});

const RESULT_FIELDS = ["interactions", "samples", "leads", "sales"] as const;
const RESULT_LABEL: Record<(typeof RESULT_FIELDS)[number], string> = {
  interactions: "Interactions",
  samples: "Samples",
  leads: "Leads",
  sales: "Sales $",
};

const isNonNegative = (s: string) => s.trim() === "" || (Number.isFinite(Number(s)) && Number(s) >= 0);
const isCount = (s: string) => s.trim() === "" || (Number.isInteger(Number(s)) && Number(s) >= 0);

/**
 * Spreadsheet-style close-out. Rows stay in place after saving (marked saved) so the
 * coordinator keeps their position while working down the list.
 */
function CloseOutGrid({ campaign }: { campaign: string | null }) {
  const q = useApi<CloseOutRow[]>(`/close-out${campaign ? `?campaign=${campaign}` : ""}`);
  const [rows, setRows] = useState<CloseOutRow[]>([]);
  const [saved, setSaved] = useState<Set<number>>(new Set());

  useEffect(() => {
    if (!q.data) return;
    setRows((prev) => {
      const known = new Set(prev.map((r) => r.id));
      return [...prev.filter((r) => saved.has(r.id) || q.data.some((x) => x.id === r.id)), ...q.data.filter((r) => !known.has(r.id))];
    });
  }, [q.data, saved]);

  if (q.isPending) return <Loading />;
  if (q.error) return <LoadError error={q.error} />;
  if (rows.length === 0) return <Empty>No events are waiting for results.</Empty>;

  const groups = new Map<number, CloseOutRow[]>();
  for (const r of rows) groups.set(r.campaign_id, [...(groups.get(r.campaign_id) ?? []), r]);

  return (
    <div className="stack">
      <p className="small muted">
        {rows.length - saved.size} to close out. Fields marked * match the campaign’s primary goal and are required. Use ↑ ↓ to move between
        rows, Tab across, and Enter to save a row.
      </p>
      {[...groups.values()].map((list) => (
        <Section key={list[0].campaign_id} title={`${list[0].client_name} — ${list[0].campaign_name}`}>
          <CampaignGrid rows={list} saved={saved} onSaved={(id) => setSaved((s) => new Set(s).add(id))} />
        </Section>
      ))}
    </div>
  );
}

function CampaignGrid({ rows, saved, onSaved }: { rows: CloseOutRow[]; saved: Set<number>; onSaved: (id: number) => void }) {
  const items = rows[0].items;
  const goal: PrimaryGoal = rows[0].primary_goal;
  const gridId = `grid-${rows[0].campaign_id}`;

  const onKeyDown = (e: KeyboardEvent<HTMLTableSectionElement>) => {
    const target = e.target as HTMLElement;
    if (!(target instanceof HTMLInputElement) || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
    const row = Number(target.dataset.row);
    const col = target.dataset.col;
    const next = document.querySelector<HTMLInputElement>(
      `#${gridId} input[data-row="${row + (e.key === "ArrowDown" ? 1 : -1)}"][data-col="${col}"]`,
    );
    if (next) {
      e.preventDefault();
      next.focus();
      next.select();
    }
  };

  return (
    <div className="table-wrap">
      <table className="table" id={gridId}>
        <thead>
          <tr>
            <th scope="col">Event</th>
            <th scope="col">Actual hours</th>
            {EXPENSE_CATEGORIES.map((c) => (
              <th key={c} scope="col" className="num">
                {EXPENSE_CATEGORY_LABEL[c]} $
              </th>
            ))}
            {items.map((i) => (
              <th key={i.item_id} scope="col" className="num">
                {i.item_name} left
              </th>
            ))}
            {RESULT_FIELDS.map((f) => (
              <th key={f} scope="col" className="num">
                {RESULT_LABEL[f]}
                {f === goal ? " *" : ""}
              </th>
            ))}
            <th scope="col">Notes</th>
            <th scope="col">
              <span className="sr-only">Save</span>
            </th>
          </tr>
        </thead>
        <tbody onKeyDown={onKeyDown}>
          {rows.map((r, i) => (
            <GridRow key={r.id} row={r} index={i} goal={goal} saved={saved.has(r.id)} onSaved={() => onSaved(r.id)} gridId={gridId} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function GridRow({
  row,
  index,
  goal,
  saved,
  onSaved,
  gridId,
}: {
  row: CloseOutRow;
  index: number;
  goal: PrimaryGoal;
  saved: boolean;
  onSaved: () => void;
  gridId: string;
}) {
  const [d, setD] = useState(() => toDraft(row));
  const [error, setError] = useState<string | null>(null);
  const openEvent = useOpenEvent();
  const save = useAction(() =>
    api(`/events/${row.id}/close-out`, {
      body: {
        actual_hours: row.assignments.map((a) => ({ assignment_id: a.id, hours: Number(d.hours[a.id] || 0) })),
        expenses: Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c, Number(d.expenses[c] || 0)])),
        quantity_left: row.items.filter((i) => d.left[i.item_id]?.trim()).map((i) => ({ item_id: i.item_id, quantity: Number(d.left[i.item_id]) })),
        results: Object.fromEntries(RESULT_FIELDS.map((f) => [f, d[f].trim() === "" ? null : Number(d[f])])),
        notes: d.notes,
      },
    }),
  );

  const invalid = (key: string, value: string, count = false) => (count ? !isCount(value) : !isNonNegative(value)) || (key === goal && value.trim() === "");
  const leftInvalid = (itemId: number) => {
    const sent = row.items.find((i) => i.item_id === itemId)!.quantity_sent;
    return !isCount(d.left[itemId] ?? "") || Number(d.left[itemId] || 0) > sent;
  };

  const submit = () => {
    const problems: string[] = [];
    if (d[goal].trim() === "") problems.push(`${RESULT_LABEL[goal]} is required`);
    const allNumbers = [
      ...Object.values(d.hours),
      ...Object.values(d.expenses),
      d.sales,
    ].every(isNonNegative);
    const allCounts = [d.interactions, d.samples, d.leads, ...Object.values(d.left)].every(isCount);
    if (!allNumbers || !allCounts) problems.push("numbers must be zero or more, and counts whole numbers");
    if (row.items.some((i) => leftInvalid(i.item_id))) problems.push("quantity left can't exceed quantity sent");
    if (problems.length > 0) {
      setError(`${problems.join("; ")}.`);
      return;
    }
    setError(null);
    save.mutate(undefined, {
      onSuccess: () => {
        onSaved();
        document.querySelector<HTMLInputElement>(`#${gridId} input[data-row="${index + 1}"]`)?.focus();
      },
    });
  };

  const cell = (col: string, value: string, onChange: (v: string) => void, label: string, opts: { invalid?: boolean; wide?: boolean } = {}) => (
    <input
      className="grid-input"
      data-row={index}
      data-col={col}
      data-wide={opts.wide ? "true" : undefined}
      type={opts.wide ? "text" : "number"}
      min={opts.wide ? undefined : 0}
      step="any"
      inputMode={opts.wide ? undefined : "decimal"}
      aria-label={`${label}, ${row.location_name} ${row.date}`}
      aria-invalid={opts.invalid || undefined}
      value={value}
      disabled={saved}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          submit();
        }
      }}
    />
  );

  return (
    <>
      <tr data-saved={saved || undefined}>
        <td className="nowrap">
          <div className="stack-tight">
            <button type="button" className="link-button bold" onClick={() => openEvent(row.id)}>
              {row.location_name}
            </button>
            <span className="small muted">{day(row.date)}</span>
          </div>
        </td>
        <td>
          {row.assignments.length === 0 ? (
            <span className="small muted">No staff</span>
          ) : (
            <div className="stack-tight">
              {row.assignments.map((a, ai) => (
                <label key={a.id} className="row row-end small">
                  <span className="muted">{a.staff_name.split(" ")[0]}</span>
                  {cell(`h${ai}`, d.hours[a.id], (v) => setD({ ...d, hours: { ...d.hours, [a.id]: v } }), `Actual hours for ${a.staff_name}`, {
                    invalid: !isNonNegative(d.hours[a.id]),
                  })}
                </label>
              ))}
            </div>
          )}
        </td>
        {EXPENSE_CATEGORIES.map((c) => (
          <td key={c} className="num">
            {cell(c, d.expenses[c], (v) => setD({ ...d, expenses: { ...d.expenses, [c]: v } }), `${EXPENSE_CATEGORY_LABEL[c]} expenses`, {
              invalid: !isNonNegative(d.expenses[c]),
            })}
          </td>
        ))}
        {row.items.map((i) => (
          <td key={i.item_id} className="num">
            <div className="stack-tight">
              {cell(`i${i.item_id}`, d.left[i.item_id] ?? "", (v) => setD({ ...d, left: { ...d.left, [i.item_id]: v } }), `${i.item_name} left`, {
                invalid: leftInvalid(i.item_id),
              })}
              <span className="small muted">of {i.quantity_sent}</span>
            </div>
          </td>
        ))}
        {RESULT_FIELDS.map((f) => (
          <td key={f} className="num">
            {cell(f, d[f], (v) => setD({ ...d, [f]: v }), RESULT_LABEL[f], { invalid: invalid(f, d[f], f !== "sales") && (f !== goal || error != null) })}
          </td>
        ))}
        <td>{cell("notes", d.notes, (v) => setD({ ...d, notes: v }), "Notes", { wide: true })}</td>
        <td>
          {saved ? (
            <span className="small muted">Saved</span>
          ) : (
            <Button variant="primary" disabled={save.isPending} onClick={submit}>
              Save
            </Button>
          )}
        </td>
      </tr>
      {(error || save.error) && (
        <tr>
          <td colSpan={99} role="alert" className="small bold">
            {error ?? (save.error as Error).message}
          </td>
        </tr>
      )}
    </>
  );
}
