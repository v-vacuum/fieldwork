import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import type { CloseOutRow, EventSummary } from "../../shared/api.ts";
import { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_LABEL, type ExpenseCategory, GOAL_LABEL, type PrimaryGoal } from "../../shared/domain.ts";
import { api, useAction, useApi } from "../api.ts";
import { EventTable, useOpenEvent } from "../components.tsx";
import { eventFilterDefs, eventSearchText } from "../eventFilters.ts";
import { day } from "../format.ts";
import { Button } from "../ui/controls.tsx";
import { Empty, LoadError, Loading } from "../ui/data.tsx";
import { FilterBar } from "../ui/FilterBar.tsx";
import { useFilters } from "../ui/filters.ts";
import { PageHeader, Section } from "../ui/layout.tsx";

export function EventsPage() {
  const q = useApi<EventSummary[]>("/events");
  const filters = useFilters(eventFilterDefs(q.data ?? []), eventSearchText);
  if (q.isPending) return <Loading />;
  if (q.error) return <LoadError error={q.error} />;
  const rows = filters.apply(q.data);
  return (
    <>
      <PageHeader title="Calendar" />
      <FilterBar filters={filters} searchLabel="Search events" count={`${rows.length} event${rows.length === 1 ? "" : "s"}`} />
      <EventTable events={rows} showCampaign />
    </>
  );
}

export function CloseOutPage() {
  const q = useApi<CloseOutRow[]>("/close-out");
  const [saved, setSaved] = useState<Map<number, CloseOutRow>>(new Map());
  const waiting = q.data ?? [];
  // Rows stay in place after saving (marked saved) so the coordinator keeps their position while working down the list.
  const rows = [...waiting, ...[...saved.values()].filter((r) => !waiting.some((x) => x.id === r.id))].sort(
    (a, b) => (a.date + a.start_time).localeCompare(b.date + b.start_time) || a.id - b.id,
  );
  const filters = useFilters(eventFilterDefs(rows, ["campaign", "client", "location", "date"]), eventSearchText);
  if (q.isPending) return <Loading />;
  if (q.error) return <LoadError error={q.error} />;
  const shown = filters.apply(rows);
  const left = filters.apply(waiting).length;

  const groups = new Map<number, CloseOutRow[]>();
  for (const r of shown) groups.set(r.campaign_id, [...(groups.get(r.campaign_id) ?? []), r]);

  return (
    <>
      <PageHeader title="Close out" />
      <FilterBar filters={filters} searchLabel="Search events" count={`${left} to close out`} />
      {shown.length === 0 && <Empty>{rows.length === 0 ? "No events are waiting for results." : "No events match."}</Empty>}
      <div className="stack">
        {[...groups.values()].map((list) => (
          <Section key={list[0].campaign_id} title={list[0].campaign_name} actions={<span className="muted">{list[0].client_name}</span>}>
            <CampaignGrid rows={list} saved={saved} onSaved={(row) => setSaved((s) => new Map(s).set(row.id, row))} />
          </Section>
        ))}
      </div>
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
  hours: Object.fromEntries(r.assignments.map((a) => [a.id, a.actual_hours?.toString() ?? ""])),
  expenses: Object.fromEntries(EXPENSE_CATEGORIES.map((c) => [c, r.expenses[c] ? String(r.expenses[c]) : ""])) as Record<ExpenseCategory, string>,
  left: Object.fromEntries(r.items.map((i) => [i.item_id, i.quantity_left?.toString() ?? ""])),
  interactions: r.results?.interactions?.toString() ?? "",
  samples: r.results?.samples?.toString() ?? "",
  leads: r.results?.leads?.toString() ?? "",
  sales: r.results?.sales?.toString() ?? "",
  notes: r.notes,
});

const RESULT_FIELDS = ["interactions", "samples", "leads", "sales"] as const;
const RESULT_LABEL: Record<(typeof RESULT_FIELDS)[number], string> = { ...GOAL_LABEL, sales: "Sales $" };

const isNonNegative = (s: string) => s.trim() === "" || (Number.isFinite(Number(s)) && Number(s) >= 0);
const isCount = (s: string) => s.trim() === "" || (Number.isInteger(Number(s)) && Number(s) >= 0);

/** Spreadsheet-style close-out: arrow keys move between rows, Tab across, Enter saves a row. */
function CampaignGrid({ rows, saved, onSaved }: { rows: CloseOutRow[]; saved: Map<number, CloseOutRow>; onSaved: (row: CloseOutRow) => void }) {
  const items = rows[0].items;
  const goal: PrimaryGoal = rows[0].primary_goal;
  const gridId = `grid-${rows[0].campaign_id}`;

  const onKeyDown = (e: KeyboardEvent<HTMLTableSectionElement>) => {
    const target = e.target as HTMLElement;
    if (!(target instanceof HTMLInputElement) || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
    e.preventDefault();
    const row = Number(target.dataset.row);
    const col = target.dataset.col;
    const next = document.querySelector<HTMLInputElement>(
      `#${gridId} input[data-row="${row + (e.key === "ArrowDown" ? 1 : -1)}"][data-col="${col}"]:not(:disabled)`,
    );
    next?.focus();
    next?.select();
  };

  return (
    <div className="table-wrap">
      <table className="table table-sticky" id={gridId}>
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
                {f === goal && (
                  <abbr className="required-mark" title="Required: the campaign's primary goal">
                    *
                  </abbr>
                )}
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
            <GridRow key={r.id} row={r} index={i} goal={goal} saved={saved.has(r.id)} onSaved={() => onSaved(r)} gridId={gridId} />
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
  const moveFocusAfterSave = useRef(false);
  const openEvent = useOpenEvent();
  const save = useAction(() =>
    api(`/events/${row.id}/close-out`, {
      body: {
        actual_hours: row.assignments.map((a) => ({ assignment_id: a.id, hours: d.hours[a.id]?.trim() ? Number(d.hours[a.id]) : null })),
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
        moveFocusAfterSave.current = true;
        onSaved();
      },
    });
  };

  // Runs after the row has rendered as saved (its inputs disabled), so focus can't be lost to the page.
  useEffect(() => {
    if (!saved || !moveFocusAfterSave.current) return;
    moveFocusAfterSave.current = false;
    const next = document.querySelector<HTMLInputElement>(`#${gridId} input[data-row="${index + 1}"]:not(:disabled)`);
    if (next) next.focus();
    else document.getElementById(`saved-${row.id}`)?.focus();
  }, [saved, gridId, index, row.id]);

  // Text inputs with a numeric keyboard: native number inputs change values on arrow keys and scroll.
  const cell = (
    col: string,
    value: string,
    onChange: (v: string) => void,
    label: string,
    opts: { invalid?: boolean; wide?: boolean; placeholder?: string } = {},
  ) => (
    <input
      className="grid-input"
      data-row={index}
      data-col={col}
      data-wide={opts.wide ? "true" : undefined}
      type="text"
      inputMode={opts.wide ? undefined : "decimal"}
      placeholder={opts.placeholder}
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
                  {cell(`h${ai}`, d.hours[a.id] ?? "", (v) => setD({ ...d, hours: { ...d.hours, [a.id]: v } }), `Actual hours for ${a.staff_name}`, {
                    invalid: !isNonNegative(d.hours[a.id] ?? ""),
                    placeholder: String(a.scheduled_hours),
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
            <span id={`saved-${row.id}`} tabIndex={-1} className="small muted">
              Saved
            </span>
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
